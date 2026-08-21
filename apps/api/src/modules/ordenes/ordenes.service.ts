import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { AgregarRepuestoDto, AgregarServicioDto } from './dto/agregar-linea.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_LINEA_AGREGADA,
    ACCION_LINEA_QUITADA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_INVALIDA,
    MENSAJE_CANTIDAD_INVALIDA,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_LINEA_INVALIDA,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_ORDEN_NO_EDITABLE,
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
    /** Criterio 2 del #68: la existencia **sumada entre bodegas** (§2.b), no la de una sola. */
    existencia: number | null;
}

/** Una opción del desplegable de líneas (#68, criterios 1 y 2). */
export interface OpcionDeServicio {
    servicioId: number;
    codigoInterno: string | null;
    nombre: string;
    precio: number | null;
}

export interface OpcionDeProducto {
    productoId: number;
    codigoInterno: string | null;
    nombre: string;
    precio: number | null;
    existencia: number | null;
}

export interface CatalogoDeLineas {
    servicios: OpcionDeServicio[];
    productos: OpcionDeProducto[];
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
    /**
     * Criterio 5 del #68. **No es una columna**: se calcula con la misma fórmula que
     * `sp_Clientes_ListarReparaciones` (#43) para que las tres pantallas que lo muestran no se
     * contradigan. `null` cuando la orden todavía no tiene líneas.
     */
    total: number | null;
    /**
     * La mano de obra de `EmpleadosXOrdenTrabajo`, **aparte del total** porque el #43 no la suma. El
     * #69 decide si los consolida — y si lo hace, en las tres pantallas a la vez.
     */
    totalManoObra: number | null;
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
    Total: number | string | null;
    TotalManoObra: number | string | null;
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
            total: numero(fila.Total),
            totalManoObra: numero(fila.TotalManoObra),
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
                existencia: numero(item.existencia)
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
     * Los dos desplegables del detalle (#68, criterios 1 y 2).
     *
     * §11.5 de la guía: los ids que viajan al servidor **salen del servidor**. Y la existencia viene
     * con el producto para que el usuario la vea **antes** de escribir la cantidad, no después del 409.
     */
    async listarCatalogoDeLineas(): Promise<CatalogoDeLineas> {
        const filas: { Servicios: string; Productos: string }[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_ListarCatalogoDeLineas', []);

        const fila = filas[0] ?? { Servicios: '[]', Productos: '[]' };

        return {
            servicios: (JSON.parse(fila.Servicios ?? '[]') as OpcionDeServicio[]).map((item) => ({
                servicioId: item.servicioId,
                codigoInterno: item.codigoInterno ?? null,
                nombre: item.nombre,
                precio: numero(item.precio)
            })),
            productos: (JSON.parse(fila.Productos ?? '[]') as OpcionDeProducto[]).map((item) => ({
                productoId: item.productoId,
                codigoInterno: item.codigoInterno ?? null,
                nombre: item.nombre,
                precio: numero(item.precio),
                existencia: numero(item.existencia)
            }))
        };
    }

    /**
     * Una línea de mano de obra (#68, criterios 1, 3 y 5).
     *
     * **El precio no viaja**: lo lee el procedimiento del catálogo y lo congela. El DTO ni siquiera
     * declara `precioUnitario`, así que mandarlo devuelve 400 en vez de ignorarse.
     */
    async agregarServicio(id: number, datos: AgregarServicioDto, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_ServiciosXOrdenTrabajo_Insertar @0, @1, @2', [id, datos.servicioId, datos.cantidad]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, usuarioId, direccionIp, ACCION_LINEA_AGREGADA, 'INSERT', 'ServiciosXOrdenTrabajo', {
            servicioId: datos.servicioId,
            cantidad: datos.cantidad
        });

        return orden;
    }

    /**
     * Una línea de repuesto (#68, criterios 2, 3, 4 y 5).
     *
     * **La autorización del criterio 4 sale de los permisos de la sesión**, no del cuerpo: el guard ya
     * los resolvió para esta petición, y una bandera que manda el cliente no autoriza nada. Es el
     * mismo patrón del descuento sobre el límite del #60.
     *
     * Sin el permiso y por encima de la existencia, el procedimiento responde con el literal del
     * criterio 4 y la pantalla lo muestra como aviso.
     *
     * **No toca `ExistenciasProductos`**: descontar es el #70.
     */
    async agregarRepuesto(
        id: number,
        datos: AgregarRepuestoDto,
        actual: { usuarioId: number; permisos: string[] },
        direccionIp: string | null
    ): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_RepuestosXOrdenTrabajo_Insertar @0, @1, @2, @3', [
            id,
            datos.productoId,
            datos.cantidad,
            actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0
        ]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, actual.usuarioId, direccionIp, ACCION_LINEA_AGREGADA, 'INSERT', 'RepuestosXOrdenTrabajo', {
            productoId: datos.productoId,
            cantidad: datos.cantidad
        });

        return orden;
    }

    async quitarServicio(id: number, lineaId: number, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_ServiciosXOrdenTrabajo_Eliminar @0, @1', [id, lineaId]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, usuarioId, direccionIp, ACCION_LINEA_QUITADA, 'DELETE', 'ServiciosXOrdenTrabajo', { lineaId });

        return orden;
    }

    async quitarRepuesto(id: number, lineaId: number, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_RepuestosXOrdenTrabajo_Eliminar @0, @1', [id, lineaId]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, usuarioId, direccionIp, ACCION_LINEA_QUITADA, 'DELETE', 'RepuestosXOrdenTrabajo', { lineaId });

        return orden;
    }

    /**
     * La auditoría de las cuatro operaciones de línea, en un solo lugar.
     *
     * Best-effort: la línea tiene su fila propia en la tabla de detalle, así que perder este registro
     * no deja la orden sin dato (§7.4 de la guía). Lo que se guarda es **el total resultante**, que es
     * lo que alguien va a querer reconstruir después.
     */
    private async auditarLinea(
        orden: OrdenRespuesta,
        usuarioId: number,
        direccionIp: string | null,
        accion: string,
        tipoOperacion: 'INSERT' | 'DELETE',
        tabla: string,
        detalle: Record<string, unknown>
    ): Promise<void> {
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion,
            tipoOperacion,
            tablaAfectada: tabla,
            registroAfectadoId: orden.id,
            valoresNuevos: JSON.stringify({ ...detalle, totalResultante: orden.total }),
            descripcion: `Orden ${orden.codigo}: ${accion.toLowerCase()}. Total ${orden.total ?? 0}.`
        });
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

        /* #68: cantidad, servicio o producto inválidos. **400**: hay que arreglar el dato. */
        if (numero === 51011) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_INVALIDA);
        }

        /*
         * Criterio 4 del #68. **409 y no 403**: el usuario puede operar la orden, lo que no alcanza es
         * la existencia. Con `inventario/autorizar-negativo` la misma petición pasa, así que no es una
         * negativa de permiso: es un aviso que hay que autorizar.
         */
        if (numero === 51012) {
            return new ConflictException(message ?? MENSAJE_EXISTENCIA_INSUFICIENTE);
        }

        if (numero === 51013) {
            return new ConflictException(message ?? MENSAJE_ORDEN_NO_EDITABLE);
        }

        if (numero === 51014) {
            return new NotFoundException(message ?? MENSAJE_LINEA_INVALIDA);
        }

        return error;
    }
}
