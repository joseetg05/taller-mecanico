import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarCitaDto } from './dto/actualizar-cita.dto';
import { CambiarEstadoCitaDto } from './dto/cambiar-estado-cita.dto';
import { CrearCitaDto } from './dto/crear-cita.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_CAMBIO_DE_ESTADO,
    ACCION_CANCELACION,
    ACCION_REPROGRAMACION,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CITA_INEXISTENTE,
    MENSAJE_CLIENTE_INVALIDO,
    MENSAJE_EMPLEADO_INVALIDO,
    MENSAJE_ESTADO_INVALIDO,
    MENSAJE_MECANICO_OCUPADO,
    MENSAJE_SERVICIO_INVALIDO,
    MENSAJE_TRANSICION_INVALIDA,
    MENSAJE_VEHICULO_INVALIDO,
    MODULO_BITACORA
} from './mensajes';

/**
 * Forma que consume el front. Trae **id y texto** de cada referencia: el id para el desplegable
 * al editar, el texto para la grilla y la agenda. Sin los textos, la agenda resolvería seis
 * nombres por cita.
 */
export interface CitaRespuesta {
    id: number;
    /** El consecutivo legible que generó el procedimiento (RF-074). */
    codigo: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    servicioId: number;
    servicio: string | null;
    empleadoAsignadoId: number;
    empleadoNombre: string | null;
    /** El puesto del mecánico, del catálogo `PuestosEmpleados` (fase 2: reemplazó a `Especialidad`). */
    puesto: string | null;
    /** ISO 8601 con `Z`. */
    fechaHora: string | null;
    duracionEstimadaMin: number | null;
    estadoCitaId: number;
    estado: string | null;
    observaciones: string | null;
}

/** Una opción de desplegable del diálogo de citas. */
export interface OpcionDeCita {
    id: number;
    nombre: string;
    activo: boolean;
    /** Sólo servicios. */
    precioBase?: number;
    /** Sólo mecánicos: su puesto, tal como lo devuelve `sp_Citas_ListarCatalogos` (clave `puesto`). */
    puesto?: string | null;
}

/** Los tres desplegables propios del módulo, en una sola respuesta. */
export interface CatalogosDeCitas {
    servicios: OpcionDeCita[];
    mecanicos: OpcionDeCita[];
    estados: OpcionDeCita[];
}

/**
 * Una cita que se solapa con el rango consultado (#51, criterio 2).
 *
 * El procedimiento devuelve **filas y no un sí/no** porque el criterio pide indicar **con cuál**
 * choca: un `boolean` no alcanza.
 */
export interface ConflictoDeAgenda {
    id: number;
    codigo: string;
    /** ISO 8601 con `Z`. */
    fechaHora: string | null;
    duracionEstimadaMin: number;
    estado: string;
    clienteNombre: string;
    placa: string;
}

/**
 * Lo que devuelve la consulta de disponibilidad. `disponible` es la conveniencia —`conflictos`
 * vacío— para que la pantalla no tenga que contar.
 */
export interface DisponibilidadDelMecanico {
    disponible: boolean;
    conflictos: ConflictoDeAgenda[];
}

/** Los filtros que la agenda (#52) necesita. Todos opcionales. */
export interface FiltrosDeCitas {
    desde?: string;
    hasta?: string;
    empleadoId?: number;
    estadoCitaId?: number;
    clienteId?: number;
}

/**
 * Órdenes que entiende `sp_Citas_Listar` (#292). Cualquier otro valor cae en el orden por
 * defecto del procedimiento (fecha ascendente).
 */
export const ORDENES_DE_CITAS = ['fecha', 'fecha_desc', 'cliente', 'cliente_desc', 'estado', 'estado_desc'] as const;
export type OrdenDeCitas = (typeof ORDENES_DE_CITAS)[number];

/** Filtros y paginación de la pestaña de lista (#292): búsqueda, orden y página, resueltos en la base. */
export interface FiltrosDeCitasPaginados extends FiltrosDeCitas {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeCitas;
}

/** Página de citas: lo que consume la grilla lazy de la pestaña de lista. */
export interface PaginaDeCitas {
    items: CitaRespuesta[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

const PAGINA_POR_DEFECTO = 1;
const TAMANIO_POR_DEFECTO = 25;
/**
 * El tamaño «grande» con el que la agenda (#52) sigue pidiendo el rango completo sin paginar: la
 * acota el propio rango de fechas, no la paginación. Es el mismo comportamiento de antes del #292.
 */
const TAMANIO_SIN_PAGINAR = 5000;

interface FilaConflicto {
    CitaID: number;
    CodigoCita: string;
    FechaHora: Date | null;
    DuracionEstimadaMin: number;
    Estado: string;
    ClienteNombre: string;
    Placa: string;
}

interface FilaCita {
    CitaID: number;
    CodigoCita: string;
    ClienteID: number;
    ClienteNombre: string;
    VehiculoID: number;
    Placa: string;
    Marca: string | null;
    Modelo: string | null;
    ServicioID: number;
    Servicio: string | null;
    EmpleadoAsignadoID: number;
    EmpleadoNombre: string | null;
    Puesto: string | null;
    FechaHora: Date | null;
    DuracionEstimadaMin: number | null;
    EstadoCitaID: number;
    Estado: string | null;
    Observaciones: string | null;
    /** Sólo viene cuando se pide con paginación (#292); `sp_Citas_Listar` la calcula con `COUNT(*) OVER()`. */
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
 * Normaliza a UTC lo que llega en el cuerpo antes de que lo vea SQL Server.
 *
 * `datetime2` **no guarda desplazamiento**, y al convertir una cadena con offset lo
 * **descarta en vez de aplicarlo**: `'2027-01-15T10:30:00-06:00'` —16:30 UTC— se guardaba
 * como `10:30`, seis horas corridas y sin ningún error. La pantalla no lo notaba porque
 * `Date.toISOString()` manda siempre en `Z`; cualquier otro cliente —una app móvil, una
 * integración, un `curl`— escribía la hora equivocada en silencio.
 *
 * Con esto las tres formas se comportan igual de predecible: `Z` queda como está, un
 * offset se convierte, y una fecha sin zona se toma como hora local del servidor, que es
 * lo que quiere decir quien la escribe a mano. El contenedor de la base corre en UTC, así
 * que lo que se guarda es UTC y `SYSDATETIME()` compara contra la misma referencia.
 */
const aUtc = (valor: string): string => new Date(valor).toISOString();

/**
 * Todo lo que este servicio hace contra `Citas` pasa por los procedimientos de
 * `sql/procedimientos/citas.sql` (criterio 6 del #49): las escrituras y las lecturas.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class CitasService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    private deFila(fila: FilaCita): CitaRespuesta {
        return {
            id: fila.CitaID,
            codigo: fila.CodigoCita,
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: fila.Marca ?? null,
            modelo: fila.Modelo ?? null,
            servicioId: fila.ServicioID,
            servicio: fila.Servicio ?? null,
            empleadoAsignadoId: fila.EmpleadoAsignadoID,
            empleadoNombre: fila.EmpleadoNombre ?? null,
            puesto: fila.Puesto ?? null,
            fechaHora: enIso(fila.FechaHora),
            duracionEstimadaMin: fila.DuracionEstimadaMin,
            estadoCitaId: fila.EstadoCitaID,
            estado: fila.Estado ?? null,
            observaciones: fila.Observaciones ?? null
        };
    }

    /**
     * La lista, con los filtros que la agenda (#52) necesita. **Filtrar en la base y no en el
     * front** es deliberado: una agenda de un día no se resuelve trayendo el año completo.
     *
     * El buscador de texto sí es del cliente, por lo del *collation* que explicó el #42.
     */
    async listar(filtros: FiltrosDeCitas = {}): Promise<CitaRespuesta[]> {
        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9', [
            null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.empleadoId ?? null,
            filtros.estadoCitaId ?? null,
            filtros.clienteId ?? null,
            /*
             * Sin búsqueda ni orden propios, y un `@TamanioPagina` explícito y grande: la agenda
             * (#52) sigue trayendo el rango de fechas completo sin paginar, igual que antes del
             * #292 — la acota el propio rango, no esto.
             */
            null,
            PAGINA_POR_DEFECTO,
            TAMANIO_SIN_PAGINAR,
            null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    /**
     * La pestaña de lista (#292, RF-078/TRV-03): búsqueda, orden y paginación resueltos en la
     * base — `sp_Citas_Listar` nunca trae todas las filas a memoria para esta vista.
     *
     * Mismo shape que devuelven los demás módulos ya paginados (`PermisosService.listar`, etc.):
     * `{ items, total }`.
     */
    async listarPaginado(filtros: FiltrosDeCitasPaginados = {}): Promise<PaginaDeCitas> {
        const pagina = filtros.pagina ?? PAGINA_POR_DEFECTO;
        const tamanioPagina = filtros.tamanioPagina ?? TAMANIO_POR_DEFECTO;

        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9', [
            null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.empleadoId ?? null,
            filtros.estadoCitaId ?? null,
            filtros.clienteId ?? null,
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

    /** La fila suelta, por el mismo procedimiento. El 404 lo decide acá. */
    async obtener(id: number): Promise<CitaRespuesta> {
        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_CITA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Los tres desplegables propios del módulo. **Clientes y vehículos no están acá**: los
     * sirven sus propios módulos, y el criterio 2 necesita pedir los vehículos *después* de
     * elegir el cliente (`GET /vehiculos?clienteId=`). Duplicarlos sería tener dos listas que
     * se desincronizan.
     */
    async listarCatalogos(citaId?: number): Promise<CatalogosDeCitas> {
        const filas: { Servicios: string; Mecanicos: string; Estados: string }[] = await this.ejecutar('EXEC sp_Citas_ListarCatalogos @0', [citaId ?? null]);

        const fila = filas[0];
        const leer = (json: string | undefined): OpcionDeCita[] => JSON.parse(json ?? '[]') as OpcionDeCita[];

        return {
            servicios: leer(fila?.Servicios),
            mecanicos: leer(fila?.Mecanicos),
            estados: leer(fila?.Estados)
        };
    }

    /**
     * Alta por `sp_Citas_Insertar` (criterios 4 y 6 del #49).
     *
     * Ni el código ni el estado viajan: el procedimiento genera el consecutivo dentro de su
     * transacción y fija `'Programada'`, que es lo que el criterio 4 pide. Devuelve la fila
     * creada con su texto resuelto, así que no hace falta una segunda lectura.
     */
    async crear(datos: CrearCitaDto): Promise<CitaRespuesta> {
        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_Insertar @0, @1, @2, @3, @4, @5, @6', [
            datos.clienteId,
            datos.vehiculoId,
            datos.servicioId,
            datos.empleadoAsignadoId,
            aUtc(datos.fechaHora),
            datos.duracionEstimadaMin,
            datos.observaciones?.trim() || null
        ]);

        return this.deFila(filas[0]);
    }

    /**
     * Edición por `sp_Citas_Actualizar` (criterio 6 del #50). Un PATCH parcial no pisa lo que
     * no viaja.
     *
     * El procedimiento revalida el par cliente/vehículo **completo** —si sólo viaja uno, se
     * compara contra el que queda en la fila— y la disponibilidad del mecánico cuando se mueve
     * la fecha, la duración o el mecánico.
     *
     * `estadoCitaId` no está en el DTO: el estado va por `cambiarEstado`, que es el que valida
     * la transición.
     */
    async actualizar(id: number, cambios: ActualizarCitaDto): Promise<CitaRespuesta> {
        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_Actualizar @0, @1, @2, @3, @4, @5, @6, @7', [
            id,
            cambios.clienteId ?? null,
            cambios.vehiculoId ?? null,
            cambios.servicioId ?? null,
            cambios.empleadoAsignadoId ?? null,
            cambios.fechaHora ?? null,
            cambios.duracionEstimadaMin ?? null,
            cambios.observaciones === undefined ? null : cambios.observaciones.trim()
        ]);

        return this.deFila(filas[0]);
    }

    /**
     * Cambio de estado (#50, criterios 1 a 5), por `sp_Citas_CambiarEstado`.
     *
     * El procedimiento valida la **transición** —la máquina de estados vive ahí y no en el
     * front, porque esconder un botón no impide un `PATCH` a mano—, exige la fecha nueva al
     * reprogramar y el motivo al cancelar, y devuelve la cita actualizada para que el criterio
     * 5 («sin recargar la página») se pueda cumplir.
     *
     * **La auditoría se escribe acá y no en el procedimiento**: el usuario y la IP los conoce
     * la petición, no la base. El motivo queda en los dos lados a propósito (§2.b): en
     * `Observaciones` lo pone el procedimiento para que se vea en el detalle, y en `Bitacoras`
     * queda con quién, cuándo y desde dónde.
     *
     * `registrar` y no `registrarObligatorio`: que la auditoría falle no puede deshacer un
     * cambio de estado que el usuario ya vio aplicado. Es la regla del proyecto desde el #29,
     * con la excepción de las contraseñas.
     */
    async cambiarEstado(id: number, datos: CambiarEstadoCitaDto, usuarioId: number, direccionIp: string | null): Promise<CitaRespuesta> {
        /*
         * El estado anterior se lee **antes** del cambio: es lo que va a `ValoresAnteriores`, y
         * después del UPDATE ya no existe.
         */
        const anterior = await this.obtener(id);

        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_CambiarEstado @0, @1, @2, @3', [
            id,
            datos.estadoCitaId,
            datos.fechaHora ?? null,
            datos.motivo?.trim() || null
        ]);

        const actualizada = this.deFila(filas[0]);
        const nombreDelEstado = (actualizada.estado ?? '').toLowerCase();

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: nombreDelEstado === 'cancelada' ? ACCION_CANCELACION : nombreDelEstado === 'reprogramada' ? ACCION_REPROGRAMACION : ACCION_CAMBIO_DE_ESTADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Citas',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ estado: anterior.estado, fechaHora: anterior.fechaHora }),
            valoresNuevos: JSON.stringify({ estado: actualizada.estado, fechaHora: actualizada.fechaHora }),
            /*
             * El motivo va en la descripción, que es el campo que se lee sin parsear JSON. Con
             * el código de la cita adelante para que el registro se entienda solo.
             */
            descripcion: [`${actualizada.codigo}: ${anterior.estado} -> ${actualizada.estado}`, datos.motivo?.trim() ? `Motivo: ${datos.motivo.trim()}` : null].filter(Boolean).join('. ')
        });

        return actualizada;
    }

    /**
     * Disponibilidad del mecánico (#51, criterios 1 a 3), por `sp_Citas_ListarConflictos`.
     *
     * Es una **consulta**, no una validación: devuelve las citas que se solapan para que la
     * pantalla pueda avisar **antes** de guardar. La regla la impone `sp_Citas_Insertar` y
     * `sp_Citas_CambiarEstado`, que llaman a `sp_Citas_ValidarDisponibilidad` y lanzan el 409.
     *
     * Esa separación es el criterio 4: esto es comodidad, aquello es la regla. Si alguien no
     * llama a este endpoint, el alta se rechaza igual.
     *
     * `citaId` excluye a la propia cita al reprogramar, o se solaparía consigo misma.
     */
    async consultarDisponibilidad(empleadoId: number, fechaHora: string, duracionEstimadaMin?: number, citaId?: number): Promise<DisponibilidadDelMecanico> {
        const filas: FilaConflicto[] = await this.ejecutar('EXEC sp_Citas_ListarConflictos @0, @1, @2, @3', [
            empleadoId,
            fechaHora,
            duracionEstimadaMin ?? null,
            citaId ?? null
        ]);

        const conflictos = filas.map((fila) => ({
            id: fila.CitaID,
            codigo: fila.CodigoCita,
            fechaHora: enIso(fila.FechaHora),
            duracionEstimadaMin: fila.DuracionEstimadaMin,
            estado: fila.Estado,
            clienteNombre: fila.ClienteNombre,
            placa: fila.Placa
        }));

        return { disponible: conflictos.length === 0, conflictos };
    }

    /** Traduce los `THROW` de los procedimientos al error HTTP que corresponde. */
    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            /*
             * El 50601 pasa **el mensaje del procedimiento**, no el literal genérico.
             *
             * `sp_Citas_Insertar` lo lanza con el texto exacto del criterio 3 del #49
             * —'Debe completar los campos obligatorios.'— así que ese caso no cambia. Pero el
             * #50 lo usa para dos cosas más precisas: falta el motivo de la cancelación, o
             * falta la fecha nueva para reprogramar. Reemplazarlas por el genérico obligaría al
             * usuario a adivinar cuál de los dos campos condicionales no mandó.
             */
            if (numero === 50601) {
                throw new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50602) {
                throw new NotFoundException(MENSAJE_CITA_INEXISTENTE);
            }

            if (numero === 50603) {
                throw new BadRequestException(message ?? MENSAJE_CLIENTE_INVALIDO);
            }

            /*
             * El procedimiento usa el mismo código para «no existe» y para «no es del cliente
             * elegido», y **el mensaje distingue**: el segundo es la regla de negocio 2 y el
             * usuario tiene que saber cuál de las dos cosas pasó. Por eso se pasa tal cual.
             */
            if (numero === 50604) {
                throw new BadRequestException(message ?? MENSAJE_VEHICULO_INVALIDO);
            }

            if (numero === 50605) {
                throw new BadRequestException(message ?? MENSAJE_SERVICIO_INVALIDO);
            }

            if (numero === 50606) {
                throw new BadRequestException(message ?? MENSAJE_EMPLEADO_INVALIDO);
            }

            if (numero === 50607) {
                throw new BadRequestException(message ?? MENSAJE_ESTADO_INVALIDO);
            }

            /*
             * El 50608 (#51, adelantado por el criterio 2 del #50) y el 50609 (la máquina de
             * estados) pasan el mensaje del procedimiento tal cual: el primero dice **con qué
             * cita** choca y el segundo **qué transición** se intentó. Un texto genérico
             * obligaría al usuario a adivinar.
             *
             * Un 409 y no un 400 para el solapamiento: el pedido está bien formado, el
             * conflicto es con el estado actual de la agenda.
             */
            if (numero === 50608) {
                throw new ConflictException(message ?? MENSAJE_MECANICO_OCUPADO);
            }

            if (numero === 50609) {
                throw new ConflictException(message ?? MENSAJE_TRANSICION_INVALIDA);
            }

            throw error;
        }
    }
}
