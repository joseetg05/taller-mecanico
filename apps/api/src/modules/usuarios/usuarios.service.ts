import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Usuario } from './usuario.entity';
import { Rol } from '../roles/rol.entity';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';

const VUELTAS_DE_SAL = 10;

@Injectable()
export class UsuariosService {
    constructor(
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
        @InjectRepository(Rol) private readonly roles: Repository<Rol>
    ) {}

    /** La contraseña no se devuelve nunca: la columna es `select: false`. */
    listar(): Promise<Usuario[]> {
        return this.usuarios.find({ order: { id: 'ASC' } });
    }

    async obtener(id: number): Promise<Usuario> {
        const usuario = await this.usuarios.findOne({ where: { id } });

        if (!usuario) {
            throw new NotFoundException('El usuario no existe.');
        }

        return usuario;
    }

    async crear(datos: CrearUsuarioDto): Promise<Usuario> {
        await this.validarUsuarioLibre(datos.usuario);
        await this.validarRolExiste(datos.rolId);

        const usuario = this.usuarios.create({
            ...datos,
            usuario: datos.usuario.trim(),
            nombre: datos.nombre.trim(),
            correo: datos.correo.trim(),
            contrasenia: await bcrypt.hash(datos.contrasenia, VUELTAS_DE_SAL),
            activo: datos.activo ?? true
        });

        const guardado = await this.usuarios.save(usuario);

        return this.obtener(guardado.id);
    }

    async actualizar(id: number, cambios: ActualizarUsuarioDto): Promise<Usuario> {
        const usuario = await this.obtener(id);

        if (cambios.usuario) {
            await this.validarUsuarioLibre(cambios.usuario, id);
        }

        if (cambios.rolId !== undefined) {
            await this.validarRolExiste(cambios.rolId);
        }

        // Omitir la contraseña deja la actual; mandarla vacía sería un error del cliente.
        const { contrasenia, ...resto } = cambios;

        Object.assign(usuario, resto);

        if (contrasenia) {
            usuario.contrasenia = await bcrypt.hash(contrasenia, VUELTAS_DE_SAL);
        }

        await this.usuarios.save(usuario);

        return this.obtener(id);
    }

    async eliminar(id: number): Promise<void> {
        await this.obtener(id);
        await this.usuarios.delete(id);
    }

    /** Devuelve el usuario CON el hash. Sólo para el módulo de autenticación. */
    buscarPorNombreConContrasenia(nombreUsuario: string): Promise<Usuario | null> {
        return this.usuarios
            .createQueryBuilder('usuario')
            .addSelect('usuario.contrasenia')
            .where('LOWER(usuario.usuario) = LOWER(:nombre)', { nombre: nombreUsuario.trim() })
            .getOne();
    }

    private async validarUsuarioLibre(nombreUsuario: string, idAExcluir?: number): Promise<void> {
        const repetido = await this.usuarios
            .createQueryBuilder('usuario')
            .where('LOWER(usuario.usuario) = LOWER(:nombre)', { nombre: nombreUsuario.trim() })
            .andWhere(idAExcluir ? 'usuario.id != :id' : '1=1', { id: idAExcluir })
            .getExists();

        if (repetido) {
            throw new ConflictException(`Ya existe un usuario con el nombre "${nombreUsuario.trim()}".`);
        }
    }

    private async validarRolExiste(rolId: number): Promise<void> {
        const existe = await this.roles.exists({ where: { id: rolId } });

        if (!existe) {
            throw new BadRequestException('El rol seleccionado no existe.');
        }
    }
}
