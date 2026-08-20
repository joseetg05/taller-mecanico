import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Rol } from './rol.entity';
import { Permiso } from '../permisos/permiso.entity';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_NOMBRE_REPETIDO, MENSAJE_ROL_INEXISTENTE, MENSAJE_SIN_PERMISOS } from './mensajes';

/**
 * Forma que consume el front: el rol con la lista explícita de permisos otorgados.
 *
 * El CSV `pantallas` que devolvía la #22 era el puente mientras la pantalla de roles
 * seguía razonando por niveles. Con casillas sobre el catálogo completo ya no
 * representa nada en la base y se reemplaza por `permisos: string[]`.
 */
export interface RolRespuesta {
    id: number;
    nombre: string;
    descripcion: string;
    permisos: string[];
    activo: boolean;
}

/** Fila de `Roles` tal cual la devuelven los procedimientos. */
interface FilaRol {
    RolID: number;
    Nombre: string;
    Descripcion: string | null;
    Estado: boolean;
}

/** Fila de `sp_PermisosXRoles_ListarPorRol`. */
interface FilaPermiso {
    PermisoID: number;
    Nombre: string;
    Modulo: string | null;
    Estado: boolean;
}

/** El SP recibe la lista como CSV y la abre con `STRING_SPLIT`. */
const aCsv = (permisos: string[]): string =>
    Array.from(new Set(permisos.map((permiso) => permiso.trim()).filter(Boolean))).join(',');

/**
 * Toda escritura sobre `Roles` y `PermisosXRoles` pasa por los procedimientos de
 * `sql/procedimientos/roles.sql` (criterio 6): el ORM no emite INSERT, UPDATE ni
 * DELETE. El repositorio queda para las lecturas.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class RolesService {
    constructor(
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Permiso) private readonly permisos: Repository<Permiso>,
        private readonly dataSource: DataSource
    ) {}

    /** Los permisos de un rol, siempre por el procedimiento (criterio 6). */
    private async permisosDelRol(id: number): Promise<string[]> {
        const filas: FilaPermiso[] = await this.ejecutar('EXEC sp_PermisosXRoles_ListarPorRol @0', [id]);

        return filas.map((fila) => fila.Nombre);
    }

    async listar(): Promise<RolRespuesta[]> {
        // Una sola consulta con la relación resuelta: N roles no son N+1 lecturas.
        const roles = await this.roles.find({ relations: { permisos: true }, order: { id: 'ASC' } });

        return roles.map((rol) => ({
            id: rol.id,
            nombre: rol.nombre,
            descripcion: rol.descripcion ?? '',
            permisos: (rol.permisos ?? [])
                .map((permiso) => permiso.nombre)
                .sort((a, b) => a.localeCompare(b)),
            activo: rol.activo
        }));
    }

    async obtener(id: number): Promise<RolRespuesta> {
        const rol = await this.buscar(id);

        return {
            id: rol.id,
            nombre: rol.nombre,
            descripcion: rol.descripcion ?? '',
            permisos: await this.permisosDelRol(id),
            activo: rol.activo
        };
    }

    async crear(datos: CrearRolDto): Promise<RolRespuesta> {
        await this.validarPermisosDelCatalogo(datos.permisos);

        const filas: FilaRol[] = await this.ejecutar('EXEC sp_Roles_Insertar @0, @1, @2, @3', [
            datos.nombre.trim(),
            datos.descripcion.trim(),
            aCsv(datos.permisos),
            datos.activo ?? true
        ]);

        return this.obtener(filas[0].RolID);
    }

    async actualizar(id: number, cambios: ActualizarRolDto): Promise<RolRespuesta> {
        await this.buscar(id);

        if (cambios.permisos !== undefined) {
            await this.validarPermisosDelCatalogo(cambios.permisos);
        }

        await this.ejecutar('EXEC sp_Roles_Actualizar @0, @1, @2, @3, @4', [
            id,
            cambios.nombre?.trim() || null,
            // `undefined` deja la descripción como está; una cadena vacía la limpia.
            cambios.descripcion === undefined ? null : cambios.descripcion.trim(),
            // `null` no toca la relación: el PATCH que sólo cambia el nombre no repone permisos.
            cambios.permisos === undefined ? null : aCsv(cambios.permisos),
            cambios.activo ?? null
        ]);

        return this.obtener(id);
    }

    /** El SP borra el rol y sus filas de `PermisosXRoles` en una transacción. */
    async eliminar(id: number): Promise<void> {
        await this.buscar(id);

        await this.ejecutar('EXEC sp_Roles_Eliminar @0', [id]);
    }

    /** Entidad de `Roles`. Uso interno; los endpoints devuelven `RolRespuesta`. */
    async buscar(id: number): Promise<Rol> {
        const rol = await this.roles.findOne({ where: { id } });

        if (!rol) {
            throw new NotFoundException(MENSAJE_ROL_INEXISTENTE);
        }

        return rol;
    }

    /**
     * El SP también lo valida y es la última palabra, pero acá se puede nombrar cada
     * clave que sobra: el 400 le sirve al front para saber qué casilla está de más.
     *
     * Las claves fuera de catálogo ya no se dan de alta al vuelo como en la #22: el
     * catálogo es el que siembra la #22 y sólo se administra desde su pantalla.
     */
    private async validarPermisosDelCatalogo(permisos: string[]): Promise<void> {
        const claves = Array.from(new Set(permisos.map((permiso) => permiso.trim()).filter(Boolean)));

        if (claves.length === 0) {
            throw new BadRequestException(MENSAJE_SIN_PERMISOS);
        }

        const existentes = await this.permisos
            .createQueryBuilder('permiso')
            .select(['permiso.nombre'])
            .where('permiso.nombre IN (:...claves)', { claves })
            .andWhere('permiso.activo = :activo', { activo: true })
            .getMany();

        const desconocidas = claves.filter((clave) => !existentes.some((permiso) => permiso.nombre === clave));

        if (desconocidas.length > 0) {
            throw new BadRequestException(`Hay permisos que no existen en el catálogo o están inactivos: ${desconocidas.join(', ')}.`);
        }
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde. Las
     * validaciones también se hacen antes en la API, pero el SP es la última palabra:
     * si dos altas simultáneas pasan el chequeo previo, acá se convierte en un 409 y
     * no en un 500.
     */
    private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero, message } = error as { number?: number; message?: string };

            if (numero === 50101) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50102) {
                throw new ConflictException(MENSAJE_NOMBRE_REPETIDO);
            }

            if (numero === 50103) {
                throw new NotFoundException(MENSAJE_ROL_INEXISTENTE);
            }

            if (numero === 50104) {
                throw new BadRequestException('No se puede eliminar: el rol está asignado a uno o más usuarios.');
            }

            if (numero === 50105) {
                throw new BadRequestException(MENSAJE_SIN_PERMISOS);
            }

            // El 50106 nombra las claves que sobran: el mensaje del SP ya es el útil.
            if (numero === 50106) {
                throw new BadRequestException(message ?? 'Hay permisos que no existen en el catálogo o están inactivos.');
            }

            throw error;
        }
    }
}
