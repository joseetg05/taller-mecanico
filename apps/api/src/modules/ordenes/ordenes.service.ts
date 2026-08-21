import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_APROBACION,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_INVALIDA,
    MENSAJE_ESTADO_NO_APROBABLE,
    MENSAJE_ORDEN_INEXISTENTE,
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
     * Aprobación (#66, criterios 3, 4 y 6).
     *
     * **Sin `dataSource.transaction` y con bitácora best-effort**, al contrario del #57. La diferencia
     * está medida, no es un descuido: `HistorialEstadosOrdenesTrabajo` existe, así que el «quién y
     * cuándo» del criterio 4 **es un dato con tabla propia** y lo escribe el procedimiento dentro de
     * su transacción. En el #57 ese dato sólo vivía en `Bitacoras` y por eso allá la auditoría entra
     * en la transacción. Es el mismo criterio que usó el #62 (§2.b del #66).
     *
     * El estado anterior se lee antes para dejarlo en `ValoresAnteriores`; si la orden no existe,
     * `obtener` ya responde 404 con su literal.
     */
    async aprobar(id: number, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const anterior = await this.obtener(id);

        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_Aprobar @0, @1, @2', [id, usuarioId, null]);

        const aprobada = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_APROBACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'OrdenesTrabajo',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
            valoresNuevos: JSON.stringify({ estado: aprobada.estado }),
            descripcion: `Orden ${aprobada.codigo} aprobada.`
        });

        return aprobada;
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

        /*
         * El 51006 es el criterio 3 del #66. **409 y no 400**: el cuerpo está bien —de hecho no hay
         * cuerpo—; lo que no admite la operación es el estado en el que está la orden.
         */
        if (numero === 51006) {
            return new ConflictException(message ?? MENSAJE_ESTADO_NO_APROBABLE);
        }

        return error;
    }
}
