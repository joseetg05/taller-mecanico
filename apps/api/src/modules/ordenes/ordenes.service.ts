import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { CambiarEstadoOrdenDto } from './dto/cambiar-estado-orden.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_CAMBIO_ESTADO,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_INVALIDA,
    MENSAJE_ESTADO_INEXISTENTE,
    MENSAJE_OBSERVACION_REQUERIDA,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_ORDEN_NO_EDITABLE,
    MENSAJE_TRANSICION_INVALIDA,
    MENSAJE_VEHICULO_INVALIDO,
    MODULO_BITACORA
} from './mensajes';

/** Una línea de mano de obra de la orden. `cantidad` son horas; el nombre es el de la columna. */
export interface ServicioDeOrden {
    id: number;
    servicioId: number;
    nombre: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
}

export interface RepuestoDeOrden {
    id: number;
    productoId: number;
    nombre: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
}

/**
 * Un evento del historial de estados (criterio 4).
 *
 * **Sale de `HistorialEstadosOrdenesTrabajo`, no de `Bitacoras`**: a diferencia de `Diagnosticos`
 * (#56) y `Cotizacion` (#61), acá el esquema **sí** previó una tabla propia para el historial. Es la
 * tercera variante del mismo problema en la misma fase.
 */
export interface EventoDeOrden {
    id: number;
    estadoOrdenId: number;
    estado: string | null;
    usuarioId: number;
    usuarioNombre: string | null;
    fechaHora: string | null;
    observaciones: string | null;
}

/** Los ocho campos del criterio 1, con el texto resuelto y las tres listas. */
export interface OrdenRespuesta {
    id: number;
    codigo: string;
    cotizacionId: number | null;
    codigoCotizacion: string | null;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    fechaApertura: string | null;
    fechaEstimadaEntrega: string | null;
    prioridad: string;
    estadoOrdenId: number;
    estado: string | null;
    observaciones: string | null;
    servicios: ServicioDeOrden[];
    repuestos: RepuestoDeOrden[];
    historial: EventoDeOrden[];
}

/** Un estado del catálogo (#71, criterio 1). Sale del servidor, no de una constante del front. */
export interface EstadoDeOrden {
    estadoOrdenId: number;
    nombre: string;
    activo: boolean;
}

/**
 * Una fila del historial con **el estado anterior derivado** (#71, criterio 4).
 *
 * La tabla guarda un solo estado por fila —el de destino—; el anterior lo calcula el procedimiento con
 * `LAG`. Guardarlo duplicado permitiría que las dos versiones se contradigan.
 */
export interface CambioDeEstadoDeOrden {
    id: number;
    estadoOrdenId: number;
    estado: string | null;
    /** `null` en la primera fila: el `'Registrada'` del #65 no viene de ningún estado. */
    estadoAnterior: string | null;
    usuarioId: number;
    usuarioNombre: string | null;
    fechaHora: string | null;
    observaciones: string | null;
}

export interface FiltrosDeOrdenes {
    clienteId?: number;
    vehiculoId?: number;
    cotizacionId?: number;
    estadoOrdenId?: number;
    prioridad?: string;
    desde?: string;
    hasta?: string;
}

interface FilaOrden {
    OrdenTrabajoID: number;
    CodigoOrdenTrabajo: string;
    CotizacionID: number | null;
    CodigoCotizacion: string | null;
    ClienteID: number;
    ClienteNombre: string;
    VehiculoID: number;
    Placa: string;
    Marca: string | null;
    Modelo: string | null;
    FechaApertura: Date | null;
    FechaEstimadaEntrega: Date | null;
    Prioridad: string;
    EstadoOrdenID: number;
    Estado: string | null;
    Observaciones: string | null;
    Servicios: string;
    Repuestos: string;
    Historial: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/*
 * Las fechas que viajan dentro de un `FOR JSON PATH` llegan **sin zona**, y tomarlas como
 * hora local corría el valor seis horas. Ver `common/fechas.ts`.
 */
const enIso = enIsoUtc;
const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

/**
 * Órdenes de trabajo (#65).
 *
 * Todo pasa por `sql/procedimientos/ordenes.sql` (criterio 6). El alta toca **cuatro tablas**
 * —cabecera, servicios, repuestos e historial— y la transacción vive en el procedimiento.
 *
 * **`crear` es el único camino a `OrdenesTrabajo` en todo el proyecto**: el #63 lo reusa a través del
 * mismo procedimiento en vez de escribir su propio `INSERT`.
 */
@Injectable()
export class OrdenesService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    /**
     * `protected` y no `private` porque el #63 lo reusa: la orden que devuelve la conversión tiene que
     * verse igual que la que devuelve `GET /ordenes/:id`.
     */
    protected deFila(fila: FilaOrden): OrdenRespuesta {
        const texto = (valor: string | null | undefined): string | null => valor ?? null;

        return {
            id: fila.OrdenTrabajoID,
            codigo: fila.CodigoOrdenTrabajo,
            cotizacionId: fila.CotizacionID ?? null,
            codigoCotizacion: texto(fila.CodigoCotizacion),
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: texto(fila.Marca),
            modelo: texto(fila.Modelo),
            fechaApertura: enIso(fila.FechaApertura),
            fechaEstimadaEntrega: enIso(fila.FechaEstimadaEntrega),
            prioridad: fila.Prioridad,
            estadoOrdenId: fila.EstadoOrdenID,
            estado: texto(fila.Estado),
            observaciones: texto(fila.Observaciones),
            servicios: (JSON.parse(fila.Servicios ?? '[]') as ServicioDeOrden[]).map((item) => ({
                id: item.id,
                servicioId: item.servicioId,
                nombre: item.nombre ?? null,
                codigoInterno: item.codigoInterno ?? null,
                cantidad: numero(item.cantidad),
                precioUnitario: numero(item.precioUnitario)
            })),
            repuestos: (JSON.parse(fila.Repuestos ?? '[]') as RepuestoDeOrden[]).map((item) => ({
                id: item.id,
                productoId: item.productoId,
                nombre: item.nombre ?? null,
                codigoInterno: item.codigoInterno ?? null,
                cantidad: numero(item.cantidad),
                precioUnitario: numero(item.precioUnitario)
            })),
            historial: (JSON.parse(fila.Historial ?? '[]') as EventoDeOrden[]).map((item) => ({
                id: item.id,
                estadoOrdenId: item.estadoOrdenId,
                estado: item.estado ?? null,
                usuarioId: item.usuarioId,
                usuarioNombre: item.usuarioNombre ?? null,
                fechaHora: enIso(item.fechaHora),
                observaciones: item.observaciones ?? null
            }))
        };
    }

    async listar(filtros: FiltrosDeOrdenes = {}): Promise<OrdenRespuesta[]> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_Listar @0, @1, @2, @3, @4, @5, @6, @7', [
            null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.cotizacionId ?? null,
            filtros.estadoOrdenId ?? null,
            filtros.prioridad ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_Obtener @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_ORDEN_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Alta por `sp_OrdenesTrabajo_Insertar` (criterios 1 a 6).
     *
     * El `usuarioId` viaja al procedimiento porque `HistorialEstadosOrdenesTrabajo.UsuarioID` es
     * `NOT NULL` y el primer registro del historial se escribe en la misma transacción (criterio 4).
     *
     * **`cotizacionId` es opcional en la firma** aunque hoy el procedimiento la exija: ver `mensajes.ts`.
     */
    async crear(datos: CrearOrdenDto, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8', [
            datos.vehiculoId,
            datos.fechaEstimadaEntrega,
            datos.prioridad,
            usuarioId,
            datos.cotizacionId ?? null,
            datos.observaciones?.trim() || null,
            datos.servicios && datos.servicios.length > 0 ? JSON.stringify(datos.servicios) : null,
            datos.repuestos && datos.repuestos.length > 0 ? JSON.stringify(datos.repuestos) : null,
            null
        ]);

        const creada = this.deFila(filas[0]);

        /*
         * Auditoría best-effort: el «quién y cuándo» del criterio 4 **tiene tabla propia**
         * (`HistorialEstadosOrdenesTrabajo`) y se escribe dentro de la transacción del procedimiento,
         * así que perder este registro no deja la orden sin responsable.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'OrdenesTrabajo',
            registroAfectadoId: creada.id,
            valoresNuevos: JSON.stringify({
                codigo: creada.codigo,
                cotizacion: creada.codigoCotizacion,
                prioridad: creada.prioridad,
                servicios: creada.servicios.length,
                repuestos: creada.repuestos.length
            }),
            descripcion: `Orden ${creada.codigo} creada para el vehículo ${creada.placa}.`
        });

        return creada;
    }

    /**
     * El catálogo de estados (#71, criterio 1).
     *
     * §11.5 de la guía: **si un id viaja al servidor, tiene que venir del servidor.** Dos pantallas ya
     * mandaron ids de una constante del front numerada 1..5 mientras la base los tenía en 3..7, y el
     * filtro consultaba otro estado **sin ningún error**. Este catálogo arranca en 1002.
     */
    async listarEstados(): Promise<EstadoDeOrden[]> {
        const filas: { EstadoOrdenTrabajoID: number; Nombre: string; Estado: boolean }[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_ListarEstados', []);

        return filas.map((fila) => ({ estadoOrdenId: fila.EstadoOrdenTrabajoID, nombre: fila.Nombre, activo: Boolean(fila.Estado) }));
    }

    /**
     * El historial con anterior y nuevo (#71, criterios 4 y 6).
     *
     * Endpoint aparte y no dentro de la orden: el detalle ya trae el historial resumido, y esta lectura
     * es la de la pestaña —con el estado anterior derivado, que es más caro de calcular—.
     */
    async listarHistorial(id: number): Promise<CambioDeEstadoDeOrden[]> {
        const filas: {
            HistorialEstadoOTID: number;
            EstadoOrdenTrabajoID: number;
            Estado: string | null;
            EstadoAnterior: string | null;
            UsuarioID: number;
            UsuarioNombre: string | null;
            FechaHora: Date | null;
            Observaciones: string | null;
        }[] = await this.ejecutar('EXEC sp_HistorialEstadosOrdenesTrabajo_Listar @0', [id]);

        return filas.map((fila) => ({
            id: fila.HistorialEstadoOTID,
            estadoOrdenId: fila.EstadoOrdenTrabajoID,
            estado: fila.Estado ?? null,
            estadoAnterior: fila.EstadoAnterior ?? null,
            usuarioId: fila.UsuarioID,
            usuarioNombre: fila.UsuarioNombre ?? null,
            fechaHora: enIso(fila.FechaHora),
            observaciones: fila.Observaciones ?? null
        }));
    }

    /**
     * Cambio de estado (#71, criterios 1, 2, 5 y 6).
     *
     * **La máquina de transiciones vive en el procedimiento**, no acá: la pantalla espeja los botones,
     * pero un `curl` pasa por el mismo camino. Y `'Aprobada'` y `'Entregada'` **se rechazan** —tienen
     * su propia acción en el #66 y el #76—, o el permiso y la confirmación de esos dos tiquetes se
     * evaden con un `PATCH`.
     *
     * La bitácora es best-effort: el «quién y cuándo» tiene tabla propia y se escribe dentro de la
     * transacción del procedimiento (§2.b del #66).
     */
    async cambiarEstado(id: number, datos: CambiarEstadoOrdenDto, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const anterior = await this.obtener(id);

        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_CambiarEstado @0, @1, @2, @3', [
            id,
            datos.estadoOrdenId,
            usuarioId,
            datos.observaciones.trim()
        ]);

        const orden = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CAMBIO_ESTADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'OrdenesTrabajo',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
            valoresNuevos: JSON.stringify({ estado: orden.estado, observaciones: datos.observaciones.trim() }),
            descripcion: `Orden ${orden.codigo}: ${anterior.estado} -> ${orden.estado}.`
        });

        return orden;
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /**
     * Traduce los `THROW` de los procedimientos. Separado de `ejecutar` para que el #63 —que corre su
     * conversión dentro de una transacción por el `manager`— pueda reusar el mismo mapeo.
     */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /* El 51001 trae el literal exacto del criterio 3 o el de la prioridad (§2.f). */
        if (numero === 51001) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (numero === 51002) {
            return new BadRequestException(message ?? MENSAJE_VEHICULO_INVALIDO);
        }

        /*
         * El 51003 incluye **la cotización obligatoria por esquema** (§2.a). **409 y no 400**: el
         * cuerpo está bien formado; lo que falta es un documento previo. Un 400 haría que la pantalla
         * marcara un campo en rojo cuando lo que hay que hacer es generar la cotización.
         */
        if (numero === 51003) {
            return new ConflictException(message ?? MENSAJE_COTIZACION_INVALIDA);
        }

        if (numero === 51004) {
            return new ConflictException(message ?? 'Falta configurar el catálogo de estados de orden de trabajo.');
        }

        if (numero === 51005) {
            return new NotFoundException(MENSAJE_ORDEN_INEXISTENTE);
        }

        /* Criterio 2 del #71: la observación, validada también en el procedimiento. */
        if (numero === 51021) {
            return new BadRequestException(message ?? MENSAJE_OBSERVACION_REQUERIDA);
        }

        /*
         * Los 51022 y 51023 son de la máquina de estados. **409**: el cuerpo está bien; lo que no admite
         * la operación es el estado actual de la orden. El 51023 además dice **por dónde va** la
         * transición que este endpoint no hace.
         */
        if (numero === 51022 || numero === 51023) {
            return new ConflictException(message ?? MENSAJE_TRANSICION_INVALIDA);
        }

        if (numero === 51024) {
            return new BadRequestException(message ?? MENSAJE_ESTADO_INEXISTENTE);
        }

        /* Criterio 3 del #71: la orden finalizada sin la autorización de `ordenes/cerrar`. */
        if (numero === 51025) {
            return new ConflictException(message ?? MENSAJE_ORDEN_NO_EDITABLE);
        }

        return error;
    }
}
