import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { RegistrarActividadDto } from './dto/registrar-actividad.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ACTIVIDAD,
    ACCION_ALTA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_INVALIDA,
    MENSAJE_ESTADO_ACTIVIDAD_INVALIDO,
    MENSAJE_FECHAS_INVERTIDAS,
    MENSAJE_HORAS_INVALIDAS,
    MENSAJE_NO_ASIGNADO,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_VEHICULO_INVALIDO,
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
}

/**
 * La asignación del #67 **y su actividad** (#69): el esquema puso las dos mitades en la misma fila, así
 * que registrar actividad actualiza esta fila en vez de agregar otra (§2.a del #69).
 */
export interface MecanicoDeOrden {
    id: number;
    empleadoId: number;
    nombre: string;
    especialidad: string | null;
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
     * Criterio 4 del #69. **No es una columna**: se calcula sumando servicios, repuestos **y la mano de
     * obra**. La misma fórmula está en `sp_Clientes_ListarReparaciones` (#43) y
     * `sp_Vehiculos_ListarHistorial` (#47): las tres cambian juntas o se contradicen.
     *
     * `null` cuando no hay nada que sumar. `null` no es `0`.
     */
    total: number | null;
    /** El desglose de la mano de obra, que es lo que hace revisable el total. */
    totalManoObra: number | null;
    servicios: ServicioDeOrden[];
    repuestos: RepuestoDeOrden[];
    mecanicos: MecanicoDeOrden[];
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
    Mecanicos: string;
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
                precioUnitario: numero(item.precioUnitario)
            })),
            /* §11.2: `FOR JSON PATH` omite las claves nulas, así que cada opcional necesita su `?? null`. */
            mecanicos: (JSON.parse(fila.Mecanicos ?? '[]') as MecanicoDeOrden[]).map((item) => ({
                id: item.id,
                empleadoId: item.empleadoId,
                nombre: item.nombre,
                especialidad: item.especialidad ?? null,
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
         * Best-effort: la actividad tiene su fila en `EmpleadosXOrdenTrabajo`, así que el «quién y
         * cuándo» no vive sólo en la bitácora (§7.4 de la guía). Lo que se anota es **quién registró
         * horas de quién**, que es el dato que alguien va a querer auditar cuando el total no cuadre.
         */
        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ACTIVIDAD,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'EmpleadosXOrdenTrabajo',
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

        return error;
    }
}
