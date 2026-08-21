import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_CONSUMO,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_INVALIDA,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_FALTA_BODEGA,
    MENSAJE_FALTA_TIPO_MOVIMIENTO,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_VEHICULO_INVALIDO,
    PERMISO_AUTORIZAR_NEGATIVO,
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
    /** #70: la existencia **sumada entre bodegas**, para verla antes y después del consumo. */
    existencia: number | null;
    existenciaMinima: number | null;
    /**
     * **La alerta del criterio 5 del #70.** No hay tabla de alertas —`Notificaciones` está vacía y es
     * del #118/#119; el mínimo es el #91—, así que la señal **viaja en la respuesta y no se
     * persiste**. Cuando el #91 exista, el dato que necesita ya sale de acá.
     */
    bajoMinimo: boolean;
    /**
     * #70 §2.e: la marca que el esquema no tiene. Se **deriva** de que exista un movimiento de «uso en
     * orden de trabajo» con el código de la orden para ese producto, así que consumir dos veces no
     * descuenta dos veces.
     */
    consumido: boolean;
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
                precioUnitario: numero(item.precioUnitario),
                existencia: numero(item.existencia),
                existenciaMinima: numero(item.existenciaMinima),
                /* `FOR JSON PATH` entrega los `bit` como `true`/`false`, pero §11.2: la clave nula no viene. */
                bajoMinimo: Boolean(item.bajoMinimo),
                consumido: Boolean(item.consumido)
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
     * Consumo de repuestos (#70, criterios 1 a 6).
     *
     * **No descuenta nada acá.** El descuento y el movimiento los hace
     * `sp_MovimientosInventario_Insertar` —el único procedimiento que escribe
     * `ExistenciasProductos`—, y `sp_OrdenesTrabajo_ConsumirRepuestos` abre la transacción que los
     * envuelve. Escribir el descuento en el servicio, o un segundo procedimiento que lo repita, es lo
     * que la trampa 1 del #70 pide no hacer: dos caminos a la misma tabla se desincronizan.
     *
     * La autorización del criterio 2 **sale de los permisos de la sesión**, no del cuerpo: si viajara
     * en la petición, cualquiera se autorizaría solo.
     *
     * Consumir dos veces **no descuenta dos veces** (§2.e): el procedimiento saltea las líneas que ya
     * tienen movimiento, y si no queda ninguna devuelve la orden sin tocar nada.
     */
    async consumirRepuestos(id: number, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<OrdenRespuesta> {
        const antes = await this.obtener(id);

        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_ConsumirRepuestos @0, @1, @2, @3', [
            id,
            actual.usuarioId,
            /* §2.b: `NULL` = cada línea sale de la bodega propia de su producto. Hoy hay una sola. */
            null,
            actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0
        ]);

        const orden = this.deFila(filas[0]);

        const consumidos = orden.repuestos.filter((linea) => linea.consumido && !antes.repuestos.some((previa) => previa.id === linea.id && previa.consumido));

        /*
         * Best-effort **y no obligatoria**: el «quién y cuándo» del consumo tiene tabla propia
         * —`MovimientosInventario` guarda usuario, fecha, existencia anterior y posterior—, así que
         * perder este registro no deja el movimiento sin responsable (§7.4 de la guía).
         */
        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CONSUMO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'ExistenciasProductos',
            registroAfectadoId: id,
            valoresNuevos: JSON.stringify({
                lineas: consumidos.map((linea) => ({ productoId: linea.productoId, cantidad: linea.cantidad, existencia: linea.existencia })),
                bajoMinimo: orden.repuestos.filter((linea) => linea.bajoMinimo).map((linea) => linea.productoId)
            }),
            descripcion: `Consumo de ${consumidos.length} repuesto(s) de la orden ${orden.codigo}.`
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

        /* #70: el catálogo de tipos de movimiento sin sembrar, o un producto sin bodega propia. */
        if (numero === 51019) {
            return new ConflictException(MENSAJE_FALTA_TIPO_MOVIMIENTO);
        }

        if (numero === 51020) {
            return new ConflictException(message ?? MENSAJE_FALTA_BODEGA);
        }

        /*
         * Los 511xx son de `sql/procedimientos/inventario.sql`, que es **la vía general** y no sabe que
         * la llama una orden. Por eso el 51106 —«dejaría la existencia en negativo», el literal del #87—
         * se traduce **al literal del criterio 2 del #70**, que es el que el usuario de esta pantalla
         * tiene que leer.
         */
        if (numero === 51106) {
            return new ConflictException(MENSAJE_EXISTENCIA_INSUFICIENTE);
        }

        if (numero === 51101 || numero === 51102 || numero === 51103 || numero === 51104 || numero === 51105) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        return error;
    }
}
