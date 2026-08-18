import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Usuario } from './usuario.entity';
import { Empleado } from '../empleados/empleado.entity';
import { Rol } from '../roles/rol.entity';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';

const VUELTAS_DE_SAL = 10;

/** Largo del prefijo `$2a$10$<22 chars de sal>` que bcrypt antepone al hash. */
const LARGO_SAL_BCRYPT = 29;

/**
 * Forma que consume el front. `nombre` no es una columna de `Usuarios`: sale de
 * `Empleados.Nombre`, y `rolId` sale de `RolesXUsuarios`.
 */
export interface UsuarioRespuesta {
    id: number;
    usuario: string;
    nombre: string;
    correo: string;
    empleadoId: number;
    rolId: number | null;
    activo: boolean;
}

@Injectable()
export class UsuariosService {
    constructor(
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Empleado) private readonly empleados: Repository<Empleado>
    ) {}

    private aRespuesta(usuario: Usuario): UsuarioRespuesta {
        return {
            id: usuario.id,
            usuario: usuario.usuario,
            nombre: usuario.empleado?.nombre ?? '',
            correo: usuario.correo ?? '',
            empleadoId: usuario.empleadoId,
            // Un solo rol por usuario mientras la UI no soporte varios (issue #24).
            rolId: usuario.roles?.[0]?.id ?? null,
            activo: usuario.activo
        };
    }

    /** La contraseña no se devuelve nunca: la columna es `select: false`. */
    async listar(): Promise<UsuarioRespuesta[]> {
        const usuarios = await this.usuarios.find({ relations: { empleado: true, roles: true }, order: { id: 'ASC' } });

        return usuarios.map((usuario) => this.aRespuesta(usuario));
    }

    async obtener(id: number): Promise<UsuarioRespuesta> {
        return this.aRespuesta(await this.buscar(id));
    }

    async crear(datos: CrearUsuarioDto): Promise<UsuarioRespuesta> {
        await this.validarUsuarioLibre(datos.usuario);

        const empleado = await this.buscarEmpleado(datos.empleadoId);
        const rol = await this.buscarRol(datos.rolId);
        const { hash, sal } = await this.hashear(datos.contrasenia);

        const usuario = this.usuarios.create({
            usuario: datos.usuario.trim(),
            correo: datos.correo.trim(),
            contrasenia: hash,
            sal,
            empleadoId: empleado.id,
            roles: [rol],
            activo: datos.activo ?? true,
            intentosFallidos: 0
        });

        const guardado = await this.usuarios.save(usuario);

        return this.obtener(guardado.id);
    }

    async actualizar(id: number, cambios: ActualizarUsuarioDto): Promise<UsuarioRespuesta> {
        const usuario = await this.buscar(id);

        if (cambios.usuario) {
            await this.validarUsuarioLibre(cambios.usuario, id);
            usuario.usuario = cambios.usuario.trim();
        }

        if (cambios.correo !== undefined) {
            usuario.correo = cambios.correo.trim();
        }

        if (cambios.empleadoId !== undefined) {
            usuario.empleadoId = (await this.buscarEmpleado(cambios.empleadoId)).id;
        }

        if (cambios.rolId !== undefined) {
            usuario.roles = [await this.buscarRol(cambios.rolId)];
        }

        if (cambios.activo !== undefined) {
            usuario.activo = cambios.activo;
        }

        // Omitir la contraseña deja la actual; mandarla vacía sería un error del cliente.
        if (cambios.contrasenia) {
            const { hash, sal } = await this.hashear(cambios.contrasenia);
            usuario.contrasenia = hash;
            usuario.sal = sal;
        }

        await this.usuarios.save(usuario);

        return this.obtener(id);
    }

    async eliminar(id: number): Promise<void> {
        const usuario = await this.buscar(id);

        // Sin esto quedan filas huérfanas en RolesXUsuarios y la FK bloquea el borrado.
        usuario.roles = [];
        await this.usuarios.save(usuario);
        await this.usuarios.delete(id);
    }

    /** Devuelve el usuario CON el hash y su rol. Sólo para el módulo de autenticación. */
    buscarPorNombreConContrasenia(nombreUsuario: string): Promise<Usuario | null> {
        return this.usuarios
            .createQueryBuilder('usuario')
            .addSelect('usuario.contrasenia')
            .leftJoinAndSelect('usuario.empleado', 'empleado')
            .leftJoinAndSelect('usuario.roles', 'rol')
            .where('LOWER(usuario.usuario) = LOWER(:nombre)', { nombre: nombreUsuario.trim() })
            .getOne();
    }

    /** Deja constancia del ingreso y reinicia el contador de intentos fallidos. */
    async registrarAcceso(id: number): Promise<void> {
        await this.usuarios.update(id, { ultimoAcceso: new Date(), intentosFallidos: 0 });
    }

    aRespuestaPublica(usuario: Usuario): UsuarioRespuesta {
        return this.aRespuesta(usuario);
    }

    private async buscar(id: number): Promise<Usuario> {
        const usuario = await this.usuarios.findOne({ where: { id }, relations: { empleado: true, roles: true } });

        if (!usuario) {
            throw new NotFoundException('El usuario no existe.');
        }

        return usuario;
    }

    /** bcrypt lleva la sal dentro del hash; `Usuarios.Sal` es NOT NULL, así que se guarda ese prefijo. */
    private async hashear(contrasenia: string): Promise<{ hash: string; sal: Buffer }> {
        const hash = await bcrypt.hash(contrasenia, VUELTAS_DE_SAL);

        return { hash, sal: Buffer.from(hash.slice(0, LARGO_SAL_BCRYPT), 'utf8') };
    }

    private async buscarEmpleado(empleadoId: number): Promise<Empleado> {
        const empleado = await this.empleados.findOne({ where: { id: empleadoId } });

        if (!empleado) {
            throw new BadRequestException('El empleado seleccionado no existe.');
        }

        return empleado;
    }

    private async buscarRol(rolId: number): Promise<Rol> {
        const rol = await this.roles.findOne({ where: { id: rolId } });

        if (!rol) {
            throw new BadRequestException('El rol seleccionado no existe.');
        }

        return rol;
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
}
