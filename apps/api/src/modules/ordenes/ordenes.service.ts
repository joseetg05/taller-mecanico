import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { AsignarMecanicosDto } from './dto/asignar-mecanicos.dto';
import { ConsumirRepuestosDto } from './dto/consumir-repuestos.dto';

import { AgregarRepuestoDto, AgregarServicioDto } from './dto/agregar-linea.dto';

import { RegistrarActividadDto } from './dto/registrar-actividad.dto';

import { CambiarEstadoOrdenDto } from './dto/cambiar-estado-orden.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ACTIVIDAD,
    ACCION_ALTA,
    ACCION_APROBACION,
    ACCION_ASIGNACION_MECANICOS,
    ACCION_CAMBIO_ESTADO,
    ACCION_CONSUMO,
    ACCION_LINEA_AGREGADA,
    ACCION_LINEA_QUITADA,
    ACCION_RETIRO_MECANICO,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CANTIDAD_INVALIDA,
    MENSAJE_COTIZACION_INVALIDA,
    MENSAJE_EMPLEADO_INACTIVO,
    MENSAJE_ESTADO_ACTIVIDAD_INVALIDO,
    MENSAJE_FECHA_FIN_REQUERIDA,
    MENSAJE_ESTADO_INEXISTENTE,
    MENSAJE_ESTADO_NO_APROBABLE,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_EXISTENCIA_INSUFICIENTE_CONSUMO,
    MENSAJE_FALTA_BODEGA,
    MENSAJE_FALTA_TIPO_MOVIMIENTO,
    MENSAJE_FECHAS_INVERTIDAS,
    MENSAJE_HORAS_INVALIDAS,
    MENSAJE_LINEA_INVALIDA,
    MENSAJE_MECANICO_CON_ACTIVIDAD,
    MENSAJE_MECANICO_NO_ASIGNADO,
    MENSAJE_NO_ASIGNADO,
    MENSAJE_OBSERVACION_REQUERIDA,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_ORDEN_NO_ASIGNABLE,
    MENSAJE_ORDEN_NO_EDITABLE,
    MENSAJE_TRANSICION_INVALIDA,
    MENSAJE_VEHICULO_INVALIDO,
    PERMISO_AUTORIZAR_NEGATIVO,
    PERMISO_EDITAR_FINALIZADA,
    PERMISO_SUPERVISION,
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

/** Una fila del desplegable de mecánicos (#67, criterio 1). */
export interface MecanicoDisponible {
    empleadoId: number;
    nombre: string;
    puesto: string | null;
    asignado: boolean;
}

/**
 * La asignación del #67 **y su actividad** (#69): el esquema puso las dos mitades en la misma fila, así
 * que registrar actividad actualiza esta fila en vez de agregar otra (§2.a del #69).
 */
export interface MecanicoDeOrden {
    id: number;
    empleadoId: number;
    nombre: string;
    puesto: string | null;
    actividad: string | null;
    fechaInicio: string | null;
    fechaFin: string | null;
    horasTrabajadas: number | null;
    costoHora: number | null;
    estadoActividad: string | null;
    observaciones: string | null;
    /** `horasTrabajadas * costoHora`, ya resuelto por la base: es lo que entra en el total. */
    costoManoObra: number | null;
}

/**
 * Un evento del historial de estados (criterio 4).
 *
 * **Sale de `HistorialEstadosOrdenesTrabajo`, no de `Bitacoras`**: a diferencia de `Diagnosticos`
 * (#56) y `Cotizaciones` (#61), acá el esquema **sí** previó una tabla propia para el historial. Es la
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
     * Criterio 4 del #69. **No es una columna**: se calcula sumando servicios, repuestos **y la mano de
     * obra**. La misma fórmula está en `sp_Clientes_ListarReparaciones` (#43) y
     * `sp_Vehiculos_ListarHistorial` (#47): las tres cambian juntas o se contradicen.
     *
     * `null` cuando no hay nada que sumar. `null` no es `0`.
     */
    total: number | null;
    /** El desglose de la mano de obra, que es lo que hace revisable el total. */
    totalManoObra: number | null;
    /**
     * #72, criterio 3. **Calculada por la base**: una orden sin fecha estimada no está atrasada, y las
     * finalizadas, facturadas, entregadas y canceladas tampoco. El «hoy» es el del servidor de base.
     */
    estaAtrasada: boolean;
    servicios: ServicioDeOrden[];
    repuestos: RepuestoDeOrden[];
    /** La asignación y su actividad (#67 y #69); el #72 los muestra como chips en la lista. */
    mecanicos: MecanicoDeOrden[];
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

/** El usuario de la petición con sus permisos, que es lo que las autorizaciones del #68 y del #71 miran. */
export interface UsuarioConPermisos {
    usuarioId: number;
    permisos: string[];
}

export interface FiltrosDeOrdenes {
    clienteId?: number;
    vehiculoId?: number;
    cotizacionId?: number;
    estadoOrdenId?: number;
    prioridad?: string;
    /** Días del taller (`2026-08-20`), no instantes: el procedimiento traduce el borde a UTC. */
    desde?: string;
    hasta?: string;
    /** #72: **por asignación**, no por un responsable que la orden no tiene. */
    empleadoId?: number;
}

/** Órdenes (de ordenamiento) que entiende `sp_OrdenesTrabajo_Listar` (#292). */
export const ORDENES_DE_ORDENES = ['fecha', 'fecha_desc', 'cliente', 'cliente_desc', 'estado', 'estado_desc'] as const;
export type OrdenDeOrdenes = (typeof ORDENES_DE_ORDENES)[number];

export interface FiltrosDeOrdenesPaginados extends FiltrosDeOrdenes {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeOrdenes;
}

export interface PaginaDeOrdenes {
    items: OrdenRespuesta[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

const PAGINA_POR_DEFECTO = 1;
const TAMANIO_POR_DEFECTO = 25;
/** Explícito y grande: preserva el comportamiento de `listar()` de antes del #292 (sin paginar). */
const TAMANIO_SIN_PAGINAR = 5000;

/** Un mecánico asignado, tal como lo trae la lista (#72, criterio 1). */
export interface MecanicoAsignadoALaOrden {
    empleadoId: number;
    nombre: string;
    puesto: string | null;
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
    EstadoOrdenTrabajoID: number;
    Estado: string | null;
    Observaciones: string | null;
    Total: number | string | null;
    TotalManoObra: number | string | null;

    EstaAtrasada: boolean;
    Servicios: string;
    Repuestos: string;
    Mecanicos: string;
    Historial: string;
    TotalRegistros?: number;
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

/**
 * La fecha que **entra** se normaliza a UTC antes de llegar al procedimiento.
 *
 * §11.3 de la guía: SQL Server **descarta el desplazamiento** en vez de aplicarlo al convertir a
 * `datetime2`, así que `'2026-09-01T14:00:00-06:00'` se guardaría como las 14:00 UTC —seis horas
 * antes de lo que el usuario quiso decir—. `toISOString()` lo resuelve una vez, acá.
 *
 * Es el mismo helper local que `citas.service.ts` (#49). Está repetido y no compartido a propósito:
 * moverlo a `common/fechas.ts` toca un archivo de otro módulo y no es de este tiquete.
 */
const aUtc = (valor: string): string => new Date(valor).toISOString();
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
            estadoOrdenId: fila.EstadoOrdenTrabajoID,
            estado: texto(fila.Estado),
            observaciones: texto(fila.Observaciones),
            total: numero(fila.Total),
            totalManoObra: numero(fila.TotalManoObra),

            estaAtrasada: Boolean(fila.EstaAtrasada),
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
            /* §11.2: `FOR JSON PATH` omite las claves nulas, así que cada opcional necesita su `?? null`. */
            mecanicos: (JSON.parse(fila.Mecanicos ?? '[]') as MecanicoDeOrden[]).map((item) => ({
                id: item.id,
                empleadoId: item.empleadoId,
                nombre: item.nombre,
                puesto: item.puesto ?? null,
                actividad: item.actividad ?? null,
                fechaInicio: enIso(item.fechaInicio),
                fechaFin: enIso(item.fechaFin),
                horasTrabajadas: numero(item.horasTrabajadas),
                costoHora: numero(item.costoHora),
                estadoActividad: item.estadoActividad ?? null,
                observaciones: item.observaciones ?? null,
                costoManoObra: numero(item.costoManoObra)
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
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12', [
            null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.cotizacionId ?? null,
            filtros.estadoOrdenId ?? null,
            filtros.prioridad ?? null,
            /*
             * Los días viajan **como los mandó la pantalla**, sin `aUtc`: el procedimiento traduce el
             * borde del día del taller a UTC con `AT TIME ZONE` (§2.b del #72). Normalizarlos acá
             * también los correría dos veces.
             */
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.empleadoId ?? null,
            null,
            PAGINA_POR_DEFECTO,
            TAMANIO_SIN_PAGINAR,
            null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    /**
     * #292 (RF-078/TRV-03): la grilla lazy de la pantalla de órdenes. Búsqueda, orden y
     * paginación resueltos por `sp_OrdenesTrabajo_Listar` en la base.
     */
    async listarPaginado(filtros: FiltrosDeOrdenesPaginados = {}): Promise<PaginaDeOrdenes> {
        const pagina = filtros.pagina ?? PAGINA_POR_DEFECTO;
        const tamanioPagina = filtros.tamanioPagina ?? TAMANIO_POR_DEFECTO;

        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12', [
            null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.cotizacionId ?? null,
            filtros.estadoOrdenId ?? null,
            filtros.prioridad ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.empleadoId ?? null,
            filtros.busqueda?.trim() || null,
            pagina,
            tamanioPagina,
            filtros.orden ?? null
        ]);

        return {
            items: filas.map((fila) => this.deFila(fila)),
            total: filas[0]?.TotalRegistros ?? 0,
            pagina,
            tamanioPagina
        };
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

    /**
     * El desplegable del criterio 1 (#67).
     *
     * **El mismo filtro que el #49** —puesto de mecánico—, y no uno nuevo: si esta pantalla filtrara
     * distinto que la de citas, los dos desplegables mostrarían gente distinta y nadie entendería por
     * qué (§2.a). Desde la alineación con el esquema oficial (fase 2), el filtro es por
     * `PuestoEmpleadoID`, no por `Especialidad` (columna eliminada).
     */
    async listarMecanicos(ordenTrabajoId?: number): Promise<MecanicoDisponible[]> {
        const filas: { EmpleadoID: number; Nombre: string; Puesto: string | null; Asignado: boolean }[] = await this.ejecutar(
            'EXEC sp_EmpleadosXOrdenTrabajo_ListarMecanicos @0',
            [ordenTrabajoId ?? null]
        );

        return filas.map((fila) => ({
            empleadoId: fila.EmpleadoID,
            nombre: fila.Nombre,
            puesto: fila.Puesto ?? null,
            asignado: Boolean(fila.Asignado)
        }));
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
            HistorialEstadoOrdenTrabajoID: number;
            EstadoOrdenTrabajoID: number;
            Estado: string | null;
            EstadoAnterior: string | null;
            UsuarioID: number;
            UsuarioNombre: string | null;
            FechaHora: Date | null;
            Observaciones: string | null;
        }[] = await this.ejecutar('EXEC sp_HistorialEstadosOrdenesTrabajo_Listar @0', [id]);

        return filas.map((fila) => ({
            id: fila.HistorialEstadoOrdenTrabajoID,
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
     * Asignación de mecánicos (#67, criterios 1, 2, 4 y 6).
     *
     * **Aditiva**: la lista agrega, no reemplaza. La tabla guarda también las horas trabajadas, así
     * que un reemplazo borraría actividad que nadie pidió borrar.
     *
     * La bitácora es best-effort: la asignación tiene su fila en `EmpleadosXOrdenesTrabajo`, así que el
     * dato no vive sólo en la auditoría (§7.4 de la guía).
     */
    async asignarMecanicos(id: number, datos: AsignarMecanicosDto, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_EmpleadosXOrdenTrabajo_Asignar @0, @1', [
            id,
            JSON.stringify(datos.mecanicos.map((linea) => ({ empleadoId: linea.empleadoId })))
        ]);

        const orden = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ASIGNACION_MECANICOS,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'EmpleadosXOrdenesTrabajo',
            registroAfectadoId: id,
            valoresNuevos: JSON.stringify({ empleados: datos.mecanicos.map((linea) => linea.empleadoId) }),
            descripcion: `Mecánicos asignados a la orden ${orden.codigo}.`
        });

        return orden;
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
    async agregarServicio(id: number, datos: AgregarServicioDto, actual: UsuarioConPermisos, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_ServiciosXOrdenTrabajo_Insertar @0, @1, @2, @3', [
            id,
            datos.servicioId,
            datos.cantidad,
            this.autorizaEdicion(actual)
        ]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, actual.usuarioId, direccionIp, ACCION_LINEA_AGREGADA, 'INSERT', 'ServiciosXOrdenesTrabajo', {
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
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_RepuestosXOrdenTrabajo_Insertar @0, @1, @2, @3, @4', [
            id,
            datos.productoId,
            datos.cantidad,
            actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0,
            this.autorizaEdicion(actual)
        ]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, actual.usuarioId, direccionIp, ACCION_LINEA_AGREGADA, 'INSERT', 'RepuestosXOrdenTrabajo', {
            productoId: datos.productoId,
            cantidad: datos.cantidad
        });

        return orden;
    }

    /**
     * Retiro de un mecánico (#67, criterios 3, 4 y 6).
     *
     * `confirmado` es **la advertencia del criterio 3 hecha regla**: sin ella, una asignación con
     * actividad responde 409 con el literal. Una advertencia que sólo vive en la pantalla la evade un
     * `curl`, y eso ya nos pasó.
     *
     * Con la confirmación **no se borra la fila**: se marca `'Retirado'`, porque las horas y su costo
     * son plata que el #69 suma al total de la orden (§2.c).
     */
    async quitarMecanico(id: number, empleadoId: number, confirmado: boolean, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_EmpleadosXOrdenTrabajo_Quitar @0, @1, @2', [id, empleadoId, confirmado ? 1 : 0]);

        const orden = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_RETIRO_MECANICO,
            tipoOperacion: 'DELETE',
            tablaAfectada: 'EmpleadosXOrdenesTrabajo',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ empleadoId }),
            descripcion: `Mecánico ${empleadoId} retirado de la orden ${orden.codigo}.`
        });

        return orden;
    }

    /**
     * Registro de actividad (#69, criterios 1 a 6).
     *
     * **`aUtc` antes del procedimiento**: SQL Server **descarta el desplazamiento** al convertir a
     * `datetime2` en vez de aplicarlo, así que una fecha con `-06:00` se guardaría con la hora local
     * como si fuera UTC. Es el defecto del §11.3 de la guía.
     *
     * **La pertenencia del criterio 5 se resuelve en la base**, no acá: lo único que el servicio aporta
     * es si el usuario supervisa —`ordenes/aprobar`—, porque eso lo sabe el guard y no la tabla. Un
     * `curl` con la cookie de un mecánico pasa por el mismo procedimiento y recibe el mismo rechazo.
     */
    async registrarActividad(
        id: number,
        datos: RegistrarActividadDto,
        actual: { usuarioId: number; permisos: string[] },
        direccionIp: string | null
    ): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_EmpleadosXOrdenTrabajo_RegistrarActividad @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10', [
            id,
            datos.empleadoId,
            actual.usuarioId,
            datos.actividadRealizada.trim(),
            datos.fechaInicio ? aUtc(datos.fechaInicio) : null,
            datos.fechaFin ? aUtc(datos.fechaFin) : null,
            datos.horasTrabajadas,
            datos.costoHora,
            datos.estadoActividad ?? null,
            datos.observaciones?.trim() || null,
            actual.permisos.includes(PERMISO_SUPERVISION) ? 1 : 0
        ]);

        const orden = this.deFila(filas[0]);

        /*
         * Best-effort: la actividad tiene su fila en `EmpleadosXOrdenesTrabajo`, así que el «quién y
         * cuándo» no vive sólo en la bitácora (§7.4 de la guía). Lo que se anota es **quién registró
         * horas de quién**, que es el dato que alguien va a querer auditar cuando el total no cuadre.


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
            accion: ACCION_ACTIVIDAD,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'EmpleadosXOrdenesTrabajo',
            registroAfectadoId: id,
            valoresNuevos: JSON.stringify({
                empleadoId: datos.empleadoId,
                horasTrabajadas: datos.horasTrabajadas,
                costoHora: datos.costoHora,
                totalResultante: orden.total
            }),
            descripcion: `Actividad del empleado ${datos.empleadoId} en la orden ${orden.codigo}. Total ${orden.total ?? 0}.`
        });

        return orden;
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
    async consumirRepuestos(
        id: number,
        datos: ConsumirRepuestosDto,
        actual: { usuarioId: number; permisos: string[] },
        direccionIp: string | null
    ): Promise<OrdenRespuesta> {
        const antes = await this.obtener(id);

        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_OrdenesTrabajo_ConsumirRepuestos @0, @1, @2, @3, @4', [
            id,
            actual.usuarioId,
            /*
             * La bodega que eligió el mecánico. `null` = cada línea sale de la bodega por omisión de su
             * producto, que es lo que hacía siempre: con un producto en dos bodegas eso dejaba la
             * primera en negativo teniendo material en la otra.
             */
            datos.bodegaId ?? null,
            actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0,
            /*
             * #93. El motivo de la excepción. Antes de este tiquete el consumo autorizaba **en
             * silencio**: quien tenía el permiso descontaba repuestos inexistentes y la bitácora
             * mostraba un consumo normal. Ahora el procedimiento lo exige si alguna línea llega a
             * quedar bajo cero.
             */
            datos.motivoAutorizacion?.trim() || null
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

    async quitarServicio(id: number, lineaId: number, actual: UsuarioConPermisos, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_ServiciosXOrdenTrabajo_Eliminar @0, @1, @2', [id, lineaId, this.autorizaEdicion(actual)]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, actual.usuarioId, direccionIp, ACCION_LINEA_QUITADA, 'DELETE', 'ServiciosXOrdenesTrabajo', { lineaId });

        return orden;
    }

    async quitarRepuesto(id: number, lineaId: number, actual: UsuarioConPermisos, direccionIp: string | null): Promise<OrdenRespuesta> {
        const filas: FilaOrden[] = await this.ejecutar('EXEC sp_RepuestosXOrdenTrabajo_Eliminar @0, @1, @2', [id, lineaId, this.autorizaEdicion(actual)]);

        const orden = this.deFila(filas[0]);
        await this.auditarLinea(orden, actual.usuarioId, direccionIp, ACCION_LINEA_QUITADA, 'DELETE', 'RepuestosXOrdenTrabajo', { lineaId });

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
    /**
     * La autorización del criterio 3 del #71, resuelta **en el servidor**.
     *
     * Los procedimientos de línea del #68 y la actividad del #69 la reenvían a
     * `sp_OrdenesTrabajo_ValidarEditable`: sin ella una orden `'Finalizada'` no se toca, y con
     * `ordenes/cerrar` sí. Si la marca viniera del cuerpo, la mandaría cualquiera.
     */
    private autorizaEdicion(actual: UsuarioConPermisos): number {
        return actual.permisos.includes(PERMISO_EDITAR_FINALIZADA) ? 1 : 0;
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

        /* Criterio 4 del #67: la orden está en un estado que no admite cambios de asignación. */
        if (numero === 51007) {
            return new ConflictException(message ?? MENSAJE_ORDEN_NO_ASIGNABLE);
        }

        /*
         * Criterio 2 del #67. **409 y no 400**: el `empleadoId` está bien formado y existe; lo que no
         * admite la operación es su estado laboral. «Arreglá el dato» es 400; «no en este momento» es
         * 409 (§4.3 de la guía).
         */
        if (numero === 51008) {
            return new ConflictException(message ?? MENSAJE_EMPLEADO_INACTIVO);
        }

        if (numero === 51009) {
            return new NotFoundException(message ?? MENSAJE_MECANICO_NO_ASIGNADO);
        }

        /*
         * Criterio 3 del #67: **no es un error, es una pregunta**. Llega como 409 con el literal, y la
         * pantalla lo convierte en el diálogo de confirmación que reintenta con `confirmar=true`.
         */
        if (numero === 51010) {
            return new ConflictException(message ?? MENSAJE_MECANICO_CON_ACTIVIDAD);
        }

        /*
         * El 51006 es el criterio 3 del #66. **409 y no 400**: el cuerpo está bien —de hecho no hay
         * cuerpo—; lo que no admite la operación es el estado en el que está la orden.
         */
        if (numero === 51006) {
            return new ConflictException(message ?? MENSAJE_ESTADO_NO_APROBABLE);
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

        /* Criterios 2 y 3 del #69. **400**: el dato está mal y hay que corregirlo. */
        if (numero === 51015) {
            return new BadRequestException(message ?? MENSAJE_FECHAS_INVERTIDAS);
        }

        if (numero === 51016) {
            return new BadRequestException(message ?? MENSAJE_HORAS_INVALIDAS);
        }

        /*
         * Criterio 5 del #69. **403 y no 409**: no es que el sistema no admita la operación ahora, es
         * que **este usuario** no tiene nada que hacer en esta orden. Es la primera autorización por
         * pertenencia del proyecto, y merece el código de una negativa de permiso.
         */
        if (numero === 51017) {
            return new ForbiddenException(message ?? MENSAJE_NO_ASIGNADO);
        }

        if (numero === 51018) {
            return new BadRequestException(message ?? MENSAJE_ESTADO_ACTIVIDAD_INVALIDO);
        }

        if (numero === 51019) {
            return new BadRequestException(message ?? MENSAJE_FECHA_FIN_REQUERIDA);
        }

        /* #70: el catálogo de tipos de movimiento sin sembrar, o un producto sin bodega propia. */
        if (numero === 51019) {
            return new ConflictException(MENSAJE_FALTA_TIPO_MOVIMIENTO);
        }

        if (numero === 51020) {
            return new ConflictException(message ?? MENSAJE_FALTA_BODEGA);
        }

        /*
         * Los **515xx** son de `sql/procedimientos/inventario.sql`, que es la vía general y no sabe que
         * la llama una orden. El #70 los había numerado `511xx`; al integrar el módulo de inventario
         * (#86 al #90) el rango quedó en `515xx`, que es el que el §4.3 de la guía le asigna. Traducir
         * los viejos habría dejado el consumo devolviendo 500 con un mensaje genérico.
         *
         * El 51516 —«dejaría la existencia en negativo»— se traduce **al literal del criterio 2 del
         * #70**, que es el que el usuario de esta pantalla tiene que leer.
         */
        if (numero === 51516) {
            return new ConflictException(message ?? MENSAJE_EXISTENCIA_INSUFICIENTE_CONSUMO);
        }

        if (numero === 51511 || numero === 51512 || numero === 51513 || numero === 51514 || numero === 51515) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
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
