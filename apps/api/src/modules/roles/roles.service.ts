import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Rol } from './rol.entity';
import { Permiso } from '../permisos/permiso.entity';
import { Usuario } from '../usuarios/usuario.entity';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';

/** Forma que consume el front: el rol con sus permisos en un solo campo CSV. */
export interface RolRespuesta {
    id: number;
    nombre: string;
    descripcion: string;
    pantallas: string;
    activo: boolean;
}

/** `usuarios/editar` -> módulo `usuarios`. */
const moduloDeClave = (clave: string): string => clave.split('/')[0] ?? '';

const clavesDesdeCsv = (csv: string): string[] => Array.from(new Set(csv.split(',').map((clave) => clave.trim()).filter(Boolean)));

@Injectable()
export class RolesService {
    constructor(
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Permiso) private readonly permisos: Repository<Permiso>,
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>
    ) {}

    /**
     * `pantallas` no es una columna: se arma con los nombres de `PermisosXRoles`.
     * El contrato con el front no cambia mientras la pantalla de permisos siga
     * siendo la actual (se reescribe en la issue #23).
     */
    private aRespuesta(rol: Rol): RolRespuesta {
        return {
            id: rol.id,
            nombre: rol.nombre,
            descripcion: rol.descripcion ?? '',
            pantallas: (rol.permisos ?? []).map((permiso) => permiso.nombre).join(','),
            activo: rol.activo
        };
    }

    async listar(): Promise<RolRespuesta[]> {
        const roles = await this.roles.find({ relations: { permisos: true }, order: { id: 'ASC' } });

        return roles.map((rol) => this.aRespuesta(rol));
    }

    async obtener(id: number): Promise<RolRespuesta> {
        return this.aRespuesta(await this.buscar(id));
    }

    async crear(datos: CrearRolDto): Promise<RolRespuesta> {
        await this.validarNombreLibre(datos.nombre);

        const rol = this.roles.create({
            nombre: datos.nombre.trim(),
            descripcion: datos.descripcion.trim(),
            activo: datos.activo ?? true,
            permisos: await this.resolverPermisos(datos.pantallas)
        });

        const guardado = await this.roles.save(rol);

        return this.obtener(guardado.id);
    }

    async actualizar(id: number, cambios: ActualizarRolDto): Promise<RolRespuesta> {
        const rol = await this.buscar(id);

        if (cambios.nombre) {
            await this.validarNombreLibre(cambios.nombre, id);
            rol.nombre = cambios.nombre.trim();
        }

        if (cambios.descripcion !== undefined) {
            rol.descripcion = cambios.descripcion.trim();
        }

        if (cambios.activo !== undefined) {
            rol.activo = cambios.activo;
        }

        if (cambios.pantallas !== undefined) {
            rol.permisos = await this.resolverPermisos(cambios.pantallas);
        }

        await this.roles.save(rol);

        return this.obtener(id);
    }

    async eliminar(id: number): Promise<void> {
        const rol = await this.buscar(id);

        // La FK de RolesXUsuarios impide borrar un rol asignado; se chequea antes
        // para dar un mensaje claro en lugar de un error de base.
        const enUso = await this.usuarios.count({ where: { roles: { id } } });

        if (enUso > 0) {
            throw new BadRequestException(`No se puede eliminar: hay ${enUso} usuario(s) con este rol.`);
        }

        // Sin esto quedan filas huérfanas en PermisosXRoles.
        rol.permisos = [];
        await this.roles.save(rol);
        await this.roles.delete(id);
    }

    /** Entidad completa con sus permisos. Uso interno; los endpoints devuelven `RolRespuesta`. */
    async buscar(id: number): Promise<Rol> {
        const rol = await this.roles.findOne({ where: { id }, relations: { permisos: true } });

        if (!rol) {
            throw new NotFoundException('El rol no existe.');
        }

        return rol;
    }

    /**
     * Convierte el CSV del front en filas de `Permisos`. Las claves que todavía no
     * están en el catálogo se dan de alta al vuelo: el catálogo definitivo (30
     * permisos, RF-014) lo siembra la issue #22 y sólo les completará la descripción.
     */
    private async resolverPermisos(csv: string): Promise<Permiso[]> {
        const claves = clavesDesdeCsv(csv);

        if (claves.length === 0) {
            return [];
        }

        const existentes = await this.permisos.find({ where: { nombre: In(claves) } });
        const faltantes = claves.filter((clave) => !existentes.some((permiso) => permiso.nombre === clave));

        if (faltantes.length === 0) {
            return existentes;
        }

        const creados = await this.permisos.save(faltantes.map((clave) => this.permisos.create({ nombre: clave, descripcion: null, modulo: moduloDeClave(clave), activo: true })));

        return [...existentes, ...creados];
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
