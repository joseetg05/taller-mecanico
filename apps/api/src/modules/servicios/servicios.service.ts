import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarPrecioDto } from './dto/actualizar-precio.dto';
import { CrearServicioDto } from './dto/crear-servicio.dto';
import { ActualizarServicioDto } from './dto/actualizar-servicio.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_CAMBIO_PRECIO,
    ACCION_CREAR_SERVICIO,
    ACCION_ACTUALIZAR_SERVICIO,
    ACCION_ELIMINAR_SERVICIO,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CODIGO_DUPLICADO,
    MENSAJE_NOMBRE_DUPLICADO,
    MENSAJE_PRECIO_INVALIDO,
    MENSAJE_SERVICIO_EN_USO,
    MENSAJE_SERVICIO_INEXISTENTE,
    MODULO_BITACORA,
} from './mensajes';

/**
 * Un servicio del catálogo (#79, #78).
 *
 * `usosEnOrdenes` y `usosEnCotizaciones` son **lo que el criterio 4 protege**: documentos que ya
 * congelaron su copia del precio y no se van a mover. La pantalla los muestra para que el cambio de
 * tarifa se haga sabiendo a qué no afecta.
 */
export interface ServicioRespuesta {
    id: number;
    codigoInterno: string;
    nombre: string;
    descripcion: string | null;
    categoriaId: number | null;
    categoria: string | null;
    precioBase: number | null;
    impuestoId: number | null;
    porcentajeImpuesto: number | null;
    activo: boolean;
    usosEnOrdenes: number;
    usosEnCotizaciones: number;
}

interface FilaServicio {
    ServicioID: number;
    CodigoInterno: string;
    Nombre: string;
    Descripcion: string | null;
    CategoriaServicioID: number | null;
    Categoria: string | null;
    PrecioBase: number | string | null;
    ImpuestoID: number | null;
    PorcentajeImpuesto: number | string | null;
    Estado: boolean;
    UsosEnOrdenes: number;
    UsosEnCotizaciones: number;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

const numero = (valor: number | string | null | undefined): number | null =>
    valor === null || valor === undefined ? null : Number(valor);

/**
 * Servicios (#79, #78).
 *
 * Lectura del catálogo, alta, edición general, cambio de precio, cambio de estado y eliminación.
 * Todo pasa por procedimientos almacenados; el ORM no emite INSERT, UPDATE ni DELETE directos.
 */
@Injectable()
export class ServiciosService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService,
    ) {}

    private deFila(fila: FilaServicio): ServicioRespuesta {
        return {
            id: fila.ServicioID,
            codigoInterno: fila.CodigoInterno,
            nombre: fila.Nombre,
            descripcion: fila.Descripcion ?? null,
            categoriaId: fila.CategoriaServicioID ?? null,
            categoria: fila.Categoria ?? null,
            precioBase: numero(fila.PrecioBase),
            impuestoId: fila.ImpuestoID ?? null,
            porcentajeImpuesto: numero(fila.PorcentajeImpuesto),
            activo: Boolean(fila.Estado),
            usosEnOrdenes: Number(fila.UsosEnOrdenes ?? 0),
            usosEnCotizaciones: Number(fila.UsosEnCotizaciones ?? 0),
        };
    }

    /* ============================================================
       Lectura
       ============================================================ */

    async listar(): Promise<ServicioRespuesta[]> {
        const filas: FilaServicio[] = await this.ejecutar('EXEC sp_Servicios_Listar @0', [null]);
        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<ServicioRespuesta> {
        const filas: FilaServicio[] = await this.ejecutar('EXEC sp_Servicios_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_SERVICIO_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /* ============================================================
       Alta (#78)
       ============================================================ */

    async insertar(datos: CrearServicioDto, usuarioId: number, direccionIp: string | null): Promise<ServicioRespuesta> {
        const filas: FilaServicio[] = await this.ejecutar(
            'EXEC sp_Servicios_Insertar @0, @1, @2, @3, @4, @5, @6',
            [
                datos.codigoInterno,
                datos.nombre,
                datos.descripcion ?? null,
                datos.categoriaServicioId,
                datos.precioBase,
                datos.impuestoId,
                datos.estado ?? true,
            ],
        );

        const servicio = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CREAR_SERVICIO,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Servicios',
            registroAfectadoId: servicio.id,
            valoresNuevos: JSON.stringify(datos),
            descripcion: `Creación del servicio "${datos.nombre}" (código: ${datos.codigoInterno}).`,
        });

        return servicio;
    }

    /* ============================================================
       Edición general (#78)
       ============================================================ */

    async actualizar(
        id: number,
        datos: ActualizarServicioDto,
        usuarioId: number,
        direccionIp: string | null,
    ): Promise<ServicioRespuesta> {
        /*
         * Leemos el servicio actual antes de actualizar, para tener los valores
         * anteriores en la bitácora. Es best-effort: si falla, la actualización
         * sigue sin bitácora.
         */
        const anterior = await this.obtener(id).catch(() => null);

        const filas: FilaServicio[] = await this.ejecutar(
            'EXEC sp_Servicios_Actualizar @0, @1, @2, @3, @4, @5, @6, @7',
            [
                id,
                datos.codigoInterno ?? null,
                datos.nombre ?? null,
                datos.descripcion ?? null,
                datos.categoriaServicioId ?? null,
                datos.precioBase ?? null,
                datos.impuestoId ?? null,
                datos.estado ?? null,
            ],
        );

        const servicio = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ACTUALIZAR_SERVICIO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Servicios',
            registroAfectadoId: id,
            valoresAnteriores: anterior ? JSON.stringify(anterior) : null,
            valoresNuevos: JSON.stringify(datos),
            descripcion: `Actualización del servicio ${id}.`,
        });

        return servicio;
    }

    /* ============================================================
       Cambio de estado (#78)
       ============================================================ */

    async cambiarEstado(id: number, estado: boolean): Promise<ServicioRespuesta> {
        const filas: FilaServicio[] = await this.ejecutar('EXEC sp_Servicios_CambiarEstado @0, @1', [id, estado]);
        return this.deFila(filas[0]);
    }

    /* ============================================================
       Eliminación (#78)
       ============================================================ */

    async eliminar(id: number, usuarioId: number, direccionIp: string | null): Promise<void> {
        /*
         * Leemos el servicio antes de eliminar para la bitácora.
         */
        const anterior = await this.obtener(id).catch(() => null);

        await this.ejecutar('EXEC sp_Servicios_Eliminar @0', [id]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ELIMINAR_SERVICIO,
            tipoOperacion: 'DELETE',
            tablaAfectada: 'Servicios',
            registroAfectadoId: id,
            valoresAnteriores: anterior ? JSON.stringify(anterior) : null,
            descripcion: `Eliminación del servicio ${id}${anterior ? ` ("${anterior.nombre}")` : ''}.`,
        });
    }

    /* ============================================================
       Cambio de precio (#79)
       ============================================================ */

    /**
     * Cambio de precio (#79, criterios 3, 5 y 6).
     *
     * **La transacción la abre el servicio**: la bitácora del criterio 3 es el **único** registro del
     * precio anterior —`Servicios.PrecioBase` guarda sólo el actual y no hay tabla de histórico—, así
     * que tiene que caer junto con el `UPDATE`. Si falla, `ROLLBACK`: es preferible que el usuario
     * reintente que perder el precio viejo para siempre.
     *
     * Es la misma excepción del §7.4 de la guía que el #29 y el #57 aplican.
     */
    async actualizarPrecio(
        id: number,
        datos: ActualizarPrecioDto,
        usuarioId: number,
        direccionIp: string | null,
    ): Promise<ServicioRespuesta> {
        return this.dataSource.transaction(async (manager) => {
            let filas: { ServicioID: number; PrecioAnterior: number | string; PrecioNuevo: number | string }[];

            try {
                /*
                 * El procedimiento devuelve **el anterior y el nuevo**: después del `UPDATE` el anterior
                 * ya no se puede recalcular, y leerlo antes de la transacción dejaría que otro cambio se
                 * colara entremedio.
                 */
                filas = (await manager.query('EXEC sp_Servicios_ActualizarPrecio @0, @1', [
                    id,
                    datos.precioBase,
                ])) as typeof filas;
            } catch (error) {
                /* `traducir` y no `ejecutar`: la sentencia tiene que ir por el `manager` de la transacción. */
                throw this.traducir(error);
            }

            const cambio = filas[0];

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_CAMBIO_PRECIO,
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'Servicios',
                    registroAfectadoId: id,
                    valoresAnteriores: JSON.stringify({ precioBase: Number(cambio.PrecioAnterior) }),
                    valoresNuevos: JSON.stringify({ precioBase: Number(cambio.PrecioNuevo) }),
                    descripcion: `Precio del servicio ${id}: ${Number(cambio.PrecioAnterior)} -> ${Number(cambio.PrecioNuevo)}.`,
                },
                manager,
            );

            const filasServicio = (await manager.query('EXEC sp_Servicios_Listar @0', [id])) as FilaServicio[];

            return this.deFila(filasServicio[0]);
        });
    }

    /* ============================================================
       Utilidades
       ============================================================ */

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `513xx`. */
    protected traducir(error: unknown): unknown {
        const { number: numeroDeError } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /* Criterio 5 del #79. **400**: el dato está mal y hay que corregirlo. */
        if (numeroDeError === 51301) {
            return new BadRequestException(message ?? MENSAJE_PRECIO_INVALIDO);
        }

        /* Servicio inexistente. **404**. */
        if (numeroDeError === 51302) {
            return new NotFoundException(message ?? MENSAJE_SERVICIO_INEXISTENTE);
        }

        /* Código duplicado. **409 Conflict**. */
        if (numeroDeError === 51303) {
            return new ConflictException(message ?? MENSAJE_CODIGO_DUPLICADO);
        }

        /* Nombre duplicado. **409 Conflict**. */
        if (numeroDeError === 51304) {
            return new ConflictException(message ?? MENSAJE_NOMBRE_DUPLICADO);
        }

        /* Campos obligatorios faltantes. **400**. */
        if (numeroDeError === 51305) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /* Categoría o impuesto inválido. **400**. */
        if (numeroDeError === 51306 || numeroDeError === 51307) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /* Estado nulo. **400**. */
        if (numeroDeError === 51310) {
            return new BadRequestException(message ?? 'El estado no puede ser nulo.');
        }

        /* Servicio en uso, no se puede eliminar. **409 Conflict**. */
        if (numeroDeError === 51311) {
            return new ConflictException(message ?? MENSAJE_SERVICIO_EN_USO);
        }

        return error;
    }
}