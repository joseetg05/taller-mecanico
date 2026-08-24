import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';
import { Permiso } from './permiso.entity';
import { ActualizarPermisoDto } from './dto/actualizar-permiso.dto';
import { ConsultarPermisosDto } from './dto/consultar-permisos.dto';
import { CrearPermisoDto } from './dto/crear-permiso.dto';

/** Fila tal cual la devuelven los procedimientos, con los nombres de la base. */
interface FilaPermiso {
    PermisoID: number;
    Nombre: string;
    Descripcion: string | null;
    /**
     * La columna real es `ModuloRuta` (ver `sql/procedimientos/permisos.sql`), no `Modulo`. Este
     * campo estaba mal nombrado y `aPermiso()` leía `fila.Modulo` — siempre `undefined`, así que la
     * columna "Módulo" de la pantalla salía vacía para todo el catálogo. Revisión general en vivo
     * posterior al bloque #121-#136, ver `docs/REVISION-GENERAL-HALLAZGOS.md`.
     */
    ModuloRuta: string | null;
    Estado: boolean;
    Total?: number;
}

/** Lo que consume la grilla: la página pedida más el total para el paginador. */
export interface PaginaDePermisos {
    items: Permiso[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

const PAGINA_POR_DEFECTO = 1;
const TAMANIO_POR_DEFECTO = 10;

/**
 * Toda escritura y el listado pasan por los procedimientos de
 * `sql/procedimientos/permisos.sql` (criterio 6): el ORM no emite INSERT, UPDATE ni
 * DELETE. El repositorio queda para lecturas puntuales de apoyo.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class PermisosService {
    constructor(
        @InjectRepository(Permiso) private readonly permisos: Repository<Permiso>,
        private readonly dataSource: DataSource
    ) {}

    private aPermiso(fila: FilaPermiso): Permiso {
        const permiso = new Permiso();

        permiso.id = fila.PermisoID;
        permiso.nombre = fila.Nombre;
        permiso.descripcion = fila.Descripcion;
        permiso.modulo = fila.ModuloRuta;
        permiso.activo = Boolean(fila.Estado);

        return permiso;
    }

    /** Búsqueda, orden y paginación los resuelve `sp_Permisos_Listar` en la base. */
    async listar(consulta: ConsultarPermisosDto = {}): Promise<PaginaDePermisos> {
        const pagina = consulta.pagina ?? PAGINA_POR_DEFECTO;
        const tamanioPagina = consulta.tamanioPagina ?? TAMANIO_POR_DEFECTO;

        const filas: FilaPermiso[] = await this.dataSource.query('EXEC sp_Permisos_Listar @0, @1, @2, @3', [
            consulta.busqueda?.trim() || null,
            pagina,
            tamanioPagina,
            consulta.orden ?? null
        ]);

        return {
            items: filas.map((fila) => this.aPermiso(fila)),
            // Sin filas no hay columna `Total`: la página quedó fuera de rango o no hay resultados.
            total: filas[0]?.Total ?? 0,
            pagina,
            tamanioPagina
        };
    }

    async obtener(id: number): Promise<Permiso> {
        const permiso = await this.permisos.findOne({ where: { id } });

        if (!permiso) {
            throw new NotFoundException('El permiso no existe.');
        }

        return permiso;
    }

    async crear(datos: CrearPermisoDto): Promise<Permiso> {
        await this.validarNombreLibre(datos.nombre);

        const filas: FilaPermiso[] = await this.ejecutar('EXEC sp_Permisos_Insertar @0, @1, @2, @3', [
            datos.nombre.trim(),
            datos.descripcion?.trim() || null,
            datos.modulo.trim(),
            datos.activo ?? true
        ]);

        return this.aPermiso(filas[0]);
    }

    async actualizar(id: number, cambios: ActualizarPermisoDto): Promise<Permiso> {
        await this.obtener(id);

        if (cambios.nombre) {
            await this.validarNombreLibre(cambios.nombre, id);
        }

        const filas: FilaPermiso[] = await this.ejecutar('EXEC sp_Permisos_Actualizar @0, @1, @2, @3, @4', [
            id,
            cambios.nombre?.trim() || null,
            // `undefined` deja la descripción como está; una cadena vacía la limpia.
            cambios.descripcion === undefined ? null : cambios.descripcion.trim(),
            cambios.modulo?.trim() || null,
            cambios.activo ?? null
        ]);

        return this.aPermiso(filas[0]);
    }

    /**
     * Un permiso asignado no se borra: se desactiva. Borrarlo dejaría roles con
     * accesos que ya nadie puede volver a otorgar (criterio 5, RF-077).
     */
    async eliminar(id: number): Promise<void> {
        await this.obtener(id);

        await this.ejecutar('EXEC sp_Permisos_Eliminar @0', [id]);
    }

    /** El nombre es único sin distinguir mayúsculas, igual que en el mock del front. */
    private async validarNombreLibre(nombre: string, idAExcluir?: number): Promise<void> {
        const repetido = await this.permisos
            .createQueryBuilder('permiso')
            .where('LOWER(permiso.nombre) = LOWER(:nombre)', { nombre: nombre.trim() })
            .andWhere(idAExcluir ? 'permiso.id != :id' : '1=1', { id: idAExcluir })
            .getExists();

        if (repetido) {
            throw new ConflictException('Ya existe un permiso con ese nombre.');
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
            const numero = (error as { number?: number }).number;

            if (numero === 50002) {
                throw new ConflictException('Ya existe un permiso con ese nombre.');
            }

            if (numero === 50003) {
                throw new NotFoundException('El permiso no existe.');
            }

            if (numero === 50004) {
                throw new BadRequestException('No se puede eliminar: el permiso está asignado a uno o más roles.');
            }

            if (numero === 50001) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            throw error;
        }
    }
}
