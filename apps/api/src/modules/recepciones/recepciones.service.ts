import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { join } from 'node:path';
import { AlmacenDeFotos, ArchivoSubido } from './fotos.almacen';
import { CrearRecepcionDto } from './dto/crear-recepcion.dto';
import { enIsoUtc } from '../../common/fechas';
import {
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CLIENTE_INVALIDO,
    MENSAJE_EMPLEADO_INVALIDO,
    MENSAJE_KILOMETRAJE_MENOR,
    MENSAJE_FOTO_INEXISTENTE,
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

/**
 * Una fotografía de la recepción (#54).
 *
 * `ruta` es **relativa** —`'5/uuid.jpg'`— y la sirve el estático de la API. Absoluta no serviría
 * en otra máquina, y la base guarda la ruta, no la imagen.
 */
export interface FotoDeRecepcion {
    id: number;
    ruta: string;
    fechaCarga: string | null;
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
    /** Sólo el detalle (`obtener`) las trae. La lista no, para no pesar de más. */
    fotos?: FotoDeRecepcion[];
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

/** Órdenes que entiende `sp_Recepciones_Listar` (#292). */
export const ORDENES_DE_RECEPCIONES = ['fecha', 'fecha_desc', 'cliente', 'cliente_desc'] as const;
export type OrdenDeRecepciones = (typeof ORDENES_DE_RECEPCIONES)[number];

export interface FiltrosDeRecepcionesPaginados extends FiltrosDeRecepciones {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeRecepciones;
}

export interface PaginaDeRecepciones {
    items: RecepcionRespuesta[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

const PAGINA_POR_DEFECTO = 1;
const TAMANIO_POR_DEFECTO = 25;
/** Explícito y grande: preserva el comportamiento de `listar()` de antes del #292 (sin paginar). */
const TAMANIO_SIN_PAGINAR = 5000;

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
    Fotos?: string;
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
    /**
     * El almacén de fotografías en disco (#54, §2.a).
     *
     * La carpeta sale de `FOTOS_RECEPCIONES_DIR` o cae en `apps/api/almacen/recepciones`. Se
     * resuelve una sola vez acá y no en cada llamada: crear el directorio en cada subida sería
     * trabajo repetido para un dato que no cambia.
     */
    private readonly fotos = new AlmacenDeFotos(process.env.FOTOS_RECEPCIONES_DIR ?? join(process.cwd(), 'almacen', 'recepciones'));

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
            })),
            /*
             * Sólo el detalle trae fotos: `sp_Recepciones_Listar` no las devuelve, y `Fotos` llega
             * `undefined` desde ahí. `undefined` y no `[]` a propósito — «no se pidieron» es
             * distinto de «no tiene».
             */
            ...(fila.Fotos !== undefined
                ? {
                      fotos: (JSON.parse(fila.Fotos ?? '[]') as { id: number; ruta: string; fechaCarga: string | null }[]).map((item) => ({
                          id: item.id,
                          ruta: item.ruta,
                          fechaCarga: enIso(item.fechaCarga)
                      }))
                  }
                : {})
        };
    }

    /**
     * La lista, con los filtros que el #54 necesita. Los accesorios y los daños vienen anidados,
     * así que la lista completa no dispara dos consultas por recepción.
     */
    async listar(filtros: FiltrosDeRecepciones = {}): Promise<RecepcionRespuesta[]> {
        const filas: FilaRecepcion[] = await this.ejecutar('EXEC sp_Recepciones_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8', [
            null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            null,
            PAGINA_POR_DEFECTO,
            TAMANIO_SIN_PAGINAR,
            null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    /**
     * #292 (RF-078/TRV-03): la grilla lazy de la pantalla de recepciones. Búsqueda, orden y
     * paginación resueltos por `sp_Recepciones_Listar` en la base.
     */
    async listarPaginado(filtros: FiltrosDeRecepcionesPaginados = {}): Promise<PaginaDeRecepciones> {
        const pagina = filtros.pagina ?? PAGINA_POR_DEFECTO;
        const tamanioPagina = filtros.tamanioPagina ?? TAMANIO_POR_DEFECTO;

        const filas: FilaRecepcion[] = await this.ejecutar('EXEC sp_Recepciones_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8', [
            null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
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

    /**
     * El detalle completo (#54, criterio 3): cabecera, accesorios, daños **y fotos**, en una sola
     * llamada por `sp_Recepciones_Obtener`.
     */
    async obtener(id: number): Promise<RecepcionRespuesta> {
        const filas: FilaRecepcion[] = await this.ejecutar('EXEC sp_Recepciones_Obtener @0', [id]);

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

    /**
     * Sube **una** fotografía (#54, criterios 1, 2 y 5).
     *
     * Una por llamada, no un lote: el criterio 5 pide subir «sin perder las ya cargadas», o sea
     * que cada foto es una operación independiente y el fallo de la tercera no toca a las dos
     * primeras. Un lote con transacción sería exactamente lo contrario.
     *
     * El orden importa: **primero el archivo al disco, después la fila**. Al revés, si la escritura
     * del archivo fallara quedaría una fila apuntando a un archivo que no existe — y el detalle
     * mostraría una imagen rota, que es peor que un archivo huérfano.
     *
     * Y si la fila falla después de escribir el archivo, el archivo se borra: es la única forma de
     * no dejar basura por un error de la base.
     */
    async subirFoto(recepcionId: number, archivo: ArchivoSubido | undefined): Promise<FotoDeRecepcion> {
        /* Que la recepción exista se comprueba antes de escribir nada en disco. */
        await this.obtener(recepcionId);

        const ruta = this.fotos.guardar(recepcionId, archivo);

        try {
            const filas: { RecepcionFotoID: number; RutaArchivo: string; FechaCarga: Date | null }[] = await this.ejecutar('EXEC sp_RecepcionesFotos_Insertar @0, @1', [
                recepcionId,
                ruta
            ]);

            return {
                id: filas[0].RecepcionFotoID,
                ruta: filas[0].RutaArchivo,
                fechaCarga: enIso(filas[0].FechaCarga)
            };
        } catch (error) {
            // La fila no se creó: el archivo que acabamos de escribir sería basura.
            this.fotos.borrar(ruta);
            throw error;
        }
    }

    /**
     * Borra una fotografía (#54, criterio 4).
     *
     * **Primero la fila, después el archivo**, y el procedimiento devuelve la ruta para que la API
     * sepa qué borrar. Al revés, si el borrado de la fila fallara el detalle mostraría una imagen
     * rota; así, en el peor caso queda un archivo de más en el disco.
     *
     * Y el borrado del archivo **no rompe la operación si falla** (§2.e): la fila ya no está y el
     * criterio se cumplió. El fallo va al log, igual que la bitácora best-effort del #26.
     */
    async eliminarFoto(fotoId: number): Promise<void> {
        const filas: { RutaArchivo: string | null }[] = await this.ejecutar('EXEC sp_RecepcionesFotos_Eliminar @0', [fotoId]);

        this.fotos.borrar(filas[0]?.RutaArchivo ?? null);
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

            if (numero === 50707) {
                throw new NotFoundException(MENSAJE_FOTO_INEXISTENTE);
            }

            throw error;
        }
    }
}
