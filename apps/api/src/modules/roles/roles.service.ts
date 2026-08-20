import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Permiso } from '../permisos/permiso.entity';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_NOMBRE_REPETIDO, MENSAJE_NO_DESACTIVAR_ROL_PROPIO, MENSAJE_ROL_EN_USO, MENSAJE_ROL_INEXISTENTE, MENSAJE_SIN_PERMISOS } from './mensajes';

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
    /**
     * Usuarios que tienen el rol asignado (criterio 1 de la #37), contados en
     * `RolesXUsuarios` por el propio procedimiento.
     *
     * Es la misma cuenta con la que `sp_Roles_Eliminar` rechaza el borrado y con la que
     * la #36 arma su mensaje: se calcula una sola vez, en la base, y viaja en la fila.
     * Calcularla en el front obligaría a traer todos los usuarios, que es justo lo que
     * no queremos en la pantalla de roles.
     */
    usuariosAsignados: number;
}

/** Fila de `Roles` tal cual la devuelven los procedimientos. */
interface FilaRol {
    RolID: number;
    Nombre: string;
    Descripcion: string | null;
    Estado: boolean;
}

/**
 * Fila de las lecturas públicas —`sp_Roles_Listar` y `sp_Roles_Obtener` (#37)—, que
 * devuelven las dos la misma forma.
 *
 * `PermisosJson` es el arreglo de claves serializado por el `FOR JSON PATH` del
 * procedimiento: `null` cuando el rol no tiene ninguno, porque el `FOR JSON` omite la
 * columna entera si no hay filas que serializar.
 */
interface FilaRolLectura {
    RolID: number;
    Nombre: string;
    Descripcion: string | null;
    Estado: boolean;
    UsuariosAsignados: number;
    PermisosJson: string | null;
}

/** Fila de `sp_RolesXUsuarios_ListarPorUsuario`, para la regla del criterio 5 de la #36. */
interface FilaRolDelUsuario {
    RolID: number;
}

/**
 * El texto que redactó el `THROW` del procedimiento, para los errores cuyo mensaje es el
 * útil (el 50104 con su `{n}` y el 50106 con las claves que sobran).
 *
 * No alcanza con `error.message`: TypeORM lo entrega prefijado con `'Error: '` cuando el
 * `THROW` viene del procedimiento que se invocó directamente —`originalError` sí trae el
 * texto limpio—, y sin esto el 400 del criterio 4 de la #36 decía
 * `'Error: No se puede eliminar: hay 2 usuario(s) con este rol.'`, que no es el literal.
 */
function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/** El SP recibe la lista como CSV y la abre con `STRING_SPLIT`. */
const aCsv = (permisos: string[]): string =>
    Array.from(new Set(permisos.map((permiso) => permiso.trim()).filter(Boolean))).join(',');

/**
 * Toda escritura sobre `Roles` y `PermisosXRoles` pasa por los procedimientos de
 * `sql/procedimientos/roles.sql` (criterio 6): el ORM no emite INSERT, UPDATE ni
 * DELETE.
 *
 * Desde la #37 tampoco quedan lecturas por repositorio: el criterio 6 de ese tiquete
 * pide que `listar()` y `obtener()` vayan por `sp_Roles_Listar` y `sp_Roles_Obtener`, así
 * que `Roles` quedó parejo — nada de esta tabla pasa por el ORM. La entidad sigue
 * existiendo porque la usan las relaciones de otros módulos.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class RolesService {
    constructor(
        // Sólo el de `Permisos`, para validar las claves que se asignan. El de `Roles` se
        // fue en la #37: desde que las dos lecturas van por procedimiento, ninguna línea de
        // este servicio toca la tabla `Roles` por el ORM.
        @InjectRepository(Permiso) private readonly permisos: Repository<Permiso>,
        private readonly dataSource: DataSource
    ) {}

    /**
     * De la fila del procedimiento a lo que consume el front. Es la ÚNICA traducción de
     * las dos lecturas (#37): `sp_Roles_Listar` y `sp_Roles_Obtener` devuelven la misma
     * forma justamente para que no haya dos mapeos que puedan divergir.
     */
    private aRespuesta(fila: FilaRolLectura): RolRespuesta {
        return {
            id: fila.RolID,
            nombre: fila.Nombre,
            descripcion: fila.Descripcion ?? '',
            // El procedimiento ya los devuelve ordenados por nombre.
            permisos: fila.PermisosJson ? (JSON.parse(fila.PermisosJson) as { nombre: string }[]).map((permiso) => permiso.nombre) : [],
            activo: Boolean(fila.Estado),
            usuariosAsignados: fila.UsuariosAsignados
        };
    }

    /**
     * La lista completa, por `sp_Roles_Listar` (criterio 6 de la #37).
     *
     * Una sola lectura para N roles: los permisos y la cuenta de usuarios vienen
     * resueltos en la propia fila, así que abrir la grilla no dispara una consulta de
     * permisos por rol (trampa 4). Antes de la #37 esto era un
     * `find({ relations: { permisos: true } })` del ORM.
     */
    async listar(): Promise<RolRespuesta[]> {
        const filas: FilaRolLectura[] = await this.ejecutar('EXEC sp_Roles_Listar', []);

        return filas.map((fila) => this.aRespuesta(fila));
    }

    /**
     * Un rol por identificador, por `sp_Roles_Obtener` (criterio 6 de la #37).
     *
     * El 404 'El rol no existe.' lo produce el `THROW 50103` del procedimiento, que
     * `ejecutar()` traduce. Es el método más caliente que toca este tiquete: además de
     * la grilla, lo ejecutan el alta, la edición, el cambio de estado (#36) y —una vez
     * por rol del usuario— el login y `GET /auth/sesion`, donde el
     * `.catch(() => null)` de `AuthService.rolesDelUsuario` cuenta con que un rol
     * inexistente lance para degradar a `null` en vez de tumbar la sesión (trampa 3).
     */
    async obtener(id: number): Promise<RolRespuesta> {
        const filas: FilaRolLectura[] = await this.ejecutar('EXEC sp_Roles_Obtener @0', [id]);

        return this.aRespuesta(filas[0]);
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
        await this.obtener(id);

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
            // Siempre `null`: desde la #36 el estado sólo se cambia por `cambiarEstado`, y
            // el DTO ya rechaza `activo` en este endpoint.
            null
        ]);

        return this.obtener(id);
    }

    /**
     * Activar o desactivar, por `sp_Roles_CambiarEstado` (criterio 6 de la #36).
     *
     * Su propio procedimiento y su propio endpoint: el `PATCH` general va por
     * `sp_Roles_Actualizar`, que puede cambiar el nombre, la descripción y los 43
     * permisos del rol, y desactivar no tiene por qué poder hacer nada de eso.
     *
     * `solicitanteId` es quien pide la operación, y está por el criterio 5: sin saber
     * quién pide, la API dejaba que un administrador desactivara su propio rol y se
     * quedara afuera del sistema.
     */
    async cambiarEstado(id: number, activo: boolean, solicitanteId: number): Promise<RolRespuesta> {
        await this.obtener(id);
        await this.rechazarDesactivarRolPropio(id, activo, solicitanteId);

        await this.ejecutar('EXEC sp_Roles_CambiarEstado @0, @1', [id, activo]);

        return this.obtener(id);
    }

    /**
     * Criterio 5 de la #36. Va en el servicio y no en el controlador ni en el
     * procedimiento —igual que `rechazarSobreUnoMismo` de la #33—: no es una regla de
     * los datos, la fila es válida igual, sino de **quién** pide la operación.
     *
     * La comparación no es «el mismo id» como en usuarios, sino «este rol es uno de los
     * míos», así que hay que leer mis roles. Salen de
     * `sp_RolesXUsuarios_ListarPorUsuario`, el mismo procedimiento que usa el módulo de
     * usuarios, y no de `peticion.usuarioAutenticado`, que sólo trae los permisos ya
     * resueltos y no de qué rol viene cada uno.
     *
     * Se rechaza cualquier rol propio, no sólo el último activo: ver
     * `MENSAJE_NO_DESACTIVAR_ROL_PROPIO`. Y sólo al desactivar — activarse un rol no
     * deja a nadie afuera.
     *
     * La lectura se hace únicamente cuando se está desactivando: activar es el caso
     * frecuente de la grilla y no tiene por qué pagar una consulta.
     */
    private async rechazarDesactivarRolPropio(id: number, activo: boolean, solicitanteId: number): Promise<void> {
        if (activo) {
            return;
        }

        const mios: FilaRolDelUsuario[] = await this.ejecutar('EXEC sp_RolesXUsuarios_ListarPorUsuario @0', [solicitanteId]);

        if (mios.some((fila) => fila.RolID === id)) {
            throw new BadRequestException(MENSAJE_NO_DESACTIVAR_ROL_PROPIO);
        }
    }

    /**
     * El SP borra el rol y sus filas de `PermisosXRoles` en una transacción, y rechaza
     * el borrado con el `{n}` del criterio 4 si el rol está asignado a alguien.
     */
    async eliminar(id: number): Promise<void> {
        await this.obtener(id);

        await this.ejecutar('EXEC sp_Roles_Eliminar @0', [id]);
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
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            if (numero === 50101) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50102) {
                throw new ConflictException(MENSAJE_NOMBRE_REPETIDO);
            }

            if (numero === 50103) {
                throw new NotFoundException(MENSAJE_ROL_INEXISTENTE);
            }

            /*
             * Criterio 4 de la #36: el mensaje del SP ya trae la cantidad de usuarios —la
             * calcula para decidir el rechazo—, así que se pasa tal cual, igual que se hace
             * con el 50106. Reescribirlo acá obligaría a una segunda consulta para
             * averiguar lo que el procedimiento ya sabe (trampa 3).
             */
            if (numero === 50104) {
                throw new BadRequestException(message ?? MENSAJE_ROL_EN_USO);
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
