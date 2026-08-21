import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import {
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CLIENTE_INVALIDO,
    MENSAJE_EMPLEADO_INVALIDO,
    MENSAJE_KILOMETRAJE_MENOR,
    MENSAJE_RECEPCION_INEXISTENTE,
    MENSAJE_VEHICULO_INVALIDO
} from './mensajes';

export interface AccesorioDeRecepcion {
    id: number;
    descripcion: string;
}

export interface DanioDeRecepcion {
    id: number;
    descripcion: string;
    /** `ZonaVehiculo` es texto libre: no hay catálogo de zonas en el esquema. */
    zona: string | null;
}

/** Los doce campos del criterio 1, más las dos listas y el texto ya resuelto. */
export interface RecepcionRespuesta {
    id: number;
    codigo: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    /** ISO 8601 con `Z`. */
    fechaHoraIngreso: string | null;
    kilometrajeActual: number | null;
    nivelCombustible: string | null;
    motivoVisita: string | null;
    descripcionProblema: string | null;
    empleadoRecibeId: number;
    empleadoRecibeNombre: string | null;
    fechaEstimadaEntrega: string | null;
    observaciones: string | null;
    accesorios: AccesorioDeRecepcion[];
    danios: DanioDeRecepcion[];
}

/** Lo que la pantalla necesita para poder advertir antes de guardar (criterio 4). */
export interface UltimoKilometraje {
    vehiculoId: number;
    /** `null` si el vehículo nunca tuvo kilometraje: ahí no hay nada con qué comparar. */
    ultimoKilometraje: number | null;
}

export interface FiltrosDeRecepciones {
    clienteId?: number;
    vehiculoId?: number;
    desde?: string;
    hasta?: string;
}

interface FilaRecepcion {
    RecepcionID: number;
    CodigoRecepcion: string;
    ClienteID: number;
    ClienteNombre: string;
    VehiculoID: number;
    Placa: string;
    Marca: string | null;
    Modelo: string | null;
    FechaHoraIngreso: Date | null;
    KilometrajeActual: number | null;
    NivelCombustible: string | null;
    MotivoVisita: string | null;
    DescripcionProblema: string | null;
    EmpleadoRecibeID: number;
    EmpleadoRecibeNombre: string | null;
    FechaEstimadaEntrega: Date | null;
    Observaciones: string | null;
    Accesorios: string;
    Danios: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

const enIso = (valor: Date | string | null | undefined): string | null => (valor ? new Date(valor).toISOString() : null);

/**
 * Normaliza a UTC lo que llega en el cuerpo antes de que lo vea SQL Server.
 *
 * Mismo motivo que en citas (#49): `datetime2` no guarda desplazamiento, y al convertir una
 * cadena con offset el motor lo **descarta en vez de aplicarlo** —`'...T08:00:00-06:00'` se
 * guardaba como 08:00 en vez de 14:00—. El navegador manda siempre `Z` y no lo notaba; cualquier
 * otro cliente escribía la hora equivocada en silencio.
 */
const aUtc = (valor: string | null | undefined): string | null => (valor ? new Date(valor).toISOString() : null);

/**
 * Todo pasa por los procedimientos de `sql/procedimientos/recepciones.sql` (criterio 6).
 *
 * El alta toca **cuatro tablas** —`Recepciones`, `RecepcionesAccesorios`, `RecepcionesDanios` y
 * `Vehiculos`— y la transacción vive en el procedimiento, no acá: si la API insertara los
 * accesorios uno por uno, un fallo en el tercero dejaría los dos primeros guardados y el criterio
 * 6 pide `ROLLBACK` completo.
 */
@Injectable()
export class RecepcionesService {
    constructor(private readonly dataSource: DataSource) {}

    private deFila(fila: FilaRecepcion): RecepcionRespuesta {
        /* `FOR JSON PATH` omite las claves nulas, así que `?? null` cierra el contrato (#47). */
        const texto = (valor: string | null | undefined): string | null => valor ?? null;

        return {
            id: fila.RecepcionID,
            codigo: fila.CodigoRecepcion,
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: texto(fila.Marca),
            modelo: texto(fila.Modelo),
            fechaHoraIngreso: enIso(fila.FechaHoraIngreso),
            kilometrajeActual: fila.KilometrajeActual,
            nivelCombustible: texto(fila.NivelCombustible),
            motivoVisita: texto(fila.MotivoVisita),
            descripcionProblema: texto(fila.DescripcionProblema),
            empleadoRecibeId: fila.EmpleadoRecibeID,
            empleadoRecibeNombre: texto(fila.EmpleadoRecibeNombre),
            fechaEstimadaEntrega: enIso(fila.FechaEstimadaEntrega),
            observaciones: texto(fila.Observaciones),
            accesorios: (JSON.parse(fila.Accesorios ?? '[]') as AccesorioDeRecepcion[]).map((item) => ({
                id: item.id,
                descripcion: item.descripcion
            })),
            danios: (JSON.parse(fila.Danios ?? '[]') as DanioDeRecepcion[]).map((item) => ({
                id: item.id,
                descripcion: item.descripcion,
                zona: item.zona ?? null
            }))
        };
    }

    /**
     * La lista, con los filtros que el #54 necesita. Los accesorios y los daños vienen anidados,
     * así que la lista completa no dispara dos consultas por recepción.
     */
    async listar(filtros: FiltrosDeRecepciones = {}): Promise<RecepcionRespuesta[]> {
        const filas: FilaRecepcion[] = await this.ejecutar('EXEC sp_Recepciones_Listar @0, @1, @2, @3, @4', [
            null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<RecepcionRespuesta> {
        const filas: FilaRecepcion[] = await this.ejecutar('EXEC sp_Recepciones_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_RECEPCION_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * El último kilometraje conocido del vehículo (criterio 4), para que la pantalla pueda
     * **advertir antes de guardar**.
     *
     * Es una consulta, no la validación: la regla la impone `sp_Recepciones_Insertar`, que rechaza
     * un kilometraje menor sin confirmar aunque nadie haya consultado esto. Es la misma separación
     * que el #51 hizo con la disponibilidad.
     */
    async ultimoKilometraje(vehiculoId: number): Promise<UltimoKilometraje> {
        const filas: { VehiculoID: number; UltimoKilometraje: number | null }[] = await this.ejecutar('EXEC sp_Recepciones_UltimoKilometraje @0', [vehiculoId]);

        return {
            vehiculoId,
            ultimoKilometraje: filas[0]?.UltimoKilometraje ?? null
        };
    }

    /**
     * Alta por `sp_Recepciones_Insertar` (criterios 2 a 6).
     *
     * Los accesorios y los daños viajan como **JSON en un parámetro**, no en una llamada por
     * renglón: así los tres `INSERT` y el `UPDATE` de `Vehiculos` quedan en la misma transacción
     * del procedimiento, que es lo que el criterio 6 pide.
     */
    async crear(datos: CrearRecepcionDto): Promise<RecepcionRespuesta> {
        const filas: FilaRecepcion[] = await this.ejecutar('EXEC sp_Recepciones_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12', [
            datos.clienteId,
            datos.vehiculoId,
            datos.empleadoRecibeId,
            datos.kilometrajeActual,
            aUtc(datos.fechaHoraIngreso),
            datos.nivelCombustible?.trim() || null,
            datos.motivoVisita?.trim() || null,
            datos.descripcionProblema?.trim() || null,
            aUtc(datos.fechaEstimadaEntrega),
            datos.observaciones?.trim() || null,
            datos.accesorios && datos.accesorios.length > 0 ? JSON.stringify(datos.accesorios) : null,
            datos.danios && datos.danios.length > 0 ? JSON.stringify(datos.danios) : null,
            datos.kilometrajeConfirmado ?? false
        ]);

        return this.deFila(filas[0]);
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            /*
             * El 50701 pasa el mensaje del procedimiento: el alta lo lanza con el literal exacto
             * del criterio 3, pero los accesorios y los daños lo usan para decir *cuál* renglón
             * está vacío. Es la misma corrección que hizo el #50.
             */
            if (numero === 50701) {
                throw new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50702) {
                throw new NotFoundException(MENSAJE_RECEPCION_INEXISTENTE);
            }

            if (numero === 50703) {
                throw new BadRequestException(message ?? MENSAJE_CLIENTE_INVALIDO);
            }

            if (numero === 50704) {
                throw new BadRequestException(message ?? MENSAJE_VEHICULO_INVALIDO);
            }

            if (numero === 50705) {
                throw new BadRequestException(message ?? MENSAJE_EMPLEADO_INVALIDO);
            }

            /*
             * Criterio 4. **409 y no 400**: el dato no está mal formado, hay un conflicto con el
             * estado que el usuario **puede aceptar** — el mismo alta con
             * `kilometrajeConfirmado: true` pasa. Un 400 diría «arreglá el dato», y el dato puede
             * estar bien (odómetro cambiado o reiniciado).
             */
            if (numero === 50706) {
                throw new ConflictException(message ?? MENSAJE_KILOMETRAJE_MENOR);
            }

            throw error;
        }
    }
}
