import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearCitaDto } from './dto/crear-cita.dto';
import {
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CITA_INEXISTENTE,
    MENSAJE_CLIENTE_INVALIDO,
    MENSAJE_EMPLEADO_INVALIDO,
    MENSAJE_ESTADO_INVALIDO,
    MENSAJE_SERVICIO_INVALIDO,
    MENSAJE_VEHICULO_INVALIDO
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
    especialidad: string | null;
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
    /** Sólo mecánicos. */
    especialidad?: string | null;
}

/** Los tres desplegables propios del módulo, en una sola respuesta. */
export interface CatalogosDeCitas {
    servicios: OpcionDeCita[];
    mecanicos: OpcionDeCita[];
    estados: OpcionDeCita[];
}

/** Los filtros que la agenda (#52) necesita. Todos opcionales. */
export interface FiltrosDeCitas {
    desde?: string;
    hasta?: string;
    empleadoId?: number;
    estadoCitaId?: number;
    clienteId?: number;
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
    Especialidad: string | null;
    FechaHora: Date | null;
    DuracionEstimadaMin: number | null;
    EstadoCitaID: number;
    Estado: string | null;
    Observaciones: string | null;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

const enIso = (valor: Date | string | null | undefined): string | null => (valor ? new Date(valor).toISOString() : null);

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
    constructor(private readonly dataSource: DataSource) {}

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
            especialidad: fila.Especialidad ?? null,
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
        const filas: FilaCita[] = await this.ejecutar('EXEC sp_Citas_Listar @0, @1, @2, @3, @4, @5', [
            null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.empleadoId ?? null,
            filtros.estadoCitaId ?? null,
            filtros.clienteId ?? null
        ]);

        return filas.map((fila) => this.deFila(fila));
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

    /** Traduce los `THROW` de los procedimientos al error HTTP que corresponde. */
    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            if (numero === 50601) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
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

            throw error;
        }
    }
}
