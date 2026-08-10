import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { Rol } from './rol.entity';
import { Usuario } from '../usuarios/usuario.entity';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';

@Injectable()
export class RolesService {
    constructor(
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>
    ) {}

    listar(): Promise<Rol[]> {
        return this.roles.find({ order: { id: 'ASC' } });
    }

    async obtener(id: number): Promise<Rol> {
        const rol = await this.roles.findOne({ where: { id } });

        if (!rol) {
            throw new NotFoundException('El rol no existe.');
        }

        return rol;
    }

    async crear(datos: CrearRolDto): Promise<Rol> {
        await this.validarNombreLibre(datos.nombre);

        const rol = this.roles.create({ ...datos, nombre: datos.nombre.trim(), activo: datos.activo ?? true });

        return this.roles.save(rol);
    }

    async actualizar(id: number, cambios: ActualizarRolDto): Promise<Rol> {
        const rol = await this.obtener(id);

        if (cambios.nombre) {
            await this.validarNombreLibre(cambios.nombre, id);
        }

        Object.assign(rol, cambios, cambios.nombre ? { nombre: cambios.nombre.trim() } : {});

        return this.roles.save(rol);
    }

    async eliminar(id: number): Promise<void> {
        await this.obtener(id);

        // La FK tiene ON DELETE RESTRICT; se chequea antes para dar un mensaje claro.
        const enUso = await this.usuarios.count({ where: { rolId: id } });

        if (enUso > 0) {
            throw new BadRequestException(`No se puede eliminar: hay ${enUso} usuario(s) con este rol.`);
        }

        await this.roles.delete(id);
    }

    /** El nombre es único sin distinguir mayúsculas, igual que en el mock. */
    private async validarNombreLibre(nombre: string, idAExcluir?: number): Promise<void> {
        const repetido = await this.roles
            .createQueryBuilder('rol')
            .where('LOWER(rol.nombre) = LOWER(:nombre)', { nombre: nombre.trim() })
            .andWhere(idAExcluir ? 'rol.id != :id' : '1=1', { id: idAExcluir })
            .getExists();

        if (repetido) {
            throw new ConflictException(`Ya existe un rol con el nombre "${nombre.trim()}".`);
        }
    }
}
