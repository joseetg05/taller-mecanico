import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearDiagnosticoDto } from './dto/crear-diagnostico.dto';
import {
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CATALOGO_INVALIDO,
    MENSAJE_DIAGNOSTICO_INEXISTENTE,
    MENSAJE_EMPLEADO_INVALIDO,
    MENSAJE_ESTADO_INVALIDO,
    MENSAJE_RECEPCION_INEXISTENTE
} from './mensajes';

/**
 * Un servicio requerido del diagnóstico (criterio 2 del #55).
 *
 * **`precioVigente` no está guardado**: se calcula del catálogo en cada lectura, porque
 * `ServiciosXDiagnosticos` no tiene columna de precio y el esquema los pone en la cotización (#60).
 *
 * Consecuencia honesta: **si el catálogo cambia, este número cambia con él.** El precio que no se
 * mueve es el de la cotización y el de la orden (#47).
 */
export interface ServicioDelDiagnostico {
    id: number;
    nombre: string;
    codigoInterno: string;
    precioVigente: number;
}

/** Un repuesto necesario (criterio 3). Con cantidad —la tabla la tiene— y con la existencia. */
export interface RepuestoDelDiagnostico {
    id: number;
    nombre: string;
    codigoInterno: string;
    cantidad: number;
    /** Del catálogo, no guardado. Mismo caso que los servicios. */
    precioVigente: number;
    /**
     * Criterio 3. **Suma de todas las bodegas**: `ExistenciasProductos` la guarda por bodega, y
     * decir «hay 4» cuando hay 3 en una y 1 en otra es cierto — elegir una escondería el resto.
     */
    existenciaDisponible: number;
}

/** Un mecánico asignado (criterio 4). El responsable siempre está en la lista. */
export interface MecanicoDelDiagnostico {
    id: number;
    nombre: string;
    especialidad: string | null;
}

/** Los nueve campos del criterio 1, con el texto resuelto y las tres listas. */
export interface DiagnosticoRespuesta {
    id: number;
    recepcionId: number;
    codigoRecepcion: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    empleadoResponsableId: number;
    empleadoResponsableNombre: string | null;
    /** ISO 8601 con `Z`. */
    fechaHora: string | null;
    problemasEncontrados: string | null;
    pruebasRealizadas: string | null;
    posiblesCausas: string | null;
    recomendaciones: string | null;
    manoObraEstimadaHoras: number | null;
    tiempoEstimadoReparacion: string | null;
    costoEstimado: number | null;
    estadoDiagnosticoId: number;
    estado: string | null;
    servicios: ServicioDelDiagnostico[];
    repuestos: RepuestoDelDiagnostico[];
    mecanicos: MecanicoDelDiagnostico[];
}

export interface FiltrosDeDiagnosticos {
    recepcionId?: number;
    estadoDiagnosticoId?: number;
    vehiculoId?: number;
    desde?: string;
    hasta?: string;
}

interface FilaDiagnostico {
    DiagnosticoID: number;
    RecepcionID: number;
    CodigoRecepcion: string;
    ClienteID: number;
    ClienteNombre: string;
    VehiculoID: number;
    Placa: string;
    Marca: string | null;
    Modelo: string | null;
    EmpleadoResponsableID: number;
    EmpleadoResponsableNombre: string | null;
    FechaHora: Date | null;
    ProblemasEncontrados: string | null;
    PruebasRealizadas: string | null;
    PosiblesCausas: string | null;
    Recomendaciones: string | null;
    ManoObraEstimadaHoras: number | string | null;
    TiempoEstimadoReparacion: string | null;
    CostoEstimado: number | string | null;
    EstadoDiagnosticoID: number;
    Estado: string | null;
    Servicios: string;
    Repuestos: string;
    Mecanicos: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

const enIso = (valor: Date | string | null | undefined): string | null => (valor ? new Date(valor).toISOString() : null);
const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

/**
 * Todo pasa por los procedimientos de `sql/procedimientos/diagnosticos.sql` (criterio 6).
 *
 * El alta toca **cuatro tablas** —la cabecera y los tres puentes— y la transacción vive en el
 * procedimiento, no acá: es lo que el criterio 6 pide y lo que el #53 ya resolvió igual.
 */
@Injectable()
export class DiagnosticosService {
    constructor(private readonly dataSource: DataSource) {}

    private deFila(fila: FilaDiagnostico): DiagnosticoRespuesta {
        /* `FOR JSON PATH` omite las claves nulas: `?? null` cierra el contrato (#47). */
        const texto = (valor: string | null | undefined): string | null => valor ?? null;

        return {
            id: fila.DiagnosticoID,
            recepcionId: fila.RecepcionID,
            codigoRecepcion: fila.CodigoRecepcion,
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: texto(fila.Marca),
            modelo: texto(fila.Modelo),
            empleadoResponsableId: fila.EmpleadoResponsableID,
            empleadoResponsableNombre: texto(fila.EmpleadoResponsableNombre),
            fechaHora: enIso(fila.FechaHora),
            problemasEncontrados: texto(fila.ProblemasEncontrados),
            pruebasRealizadas: texto(fila.PruebasRealizadas),
            posiblesCausas: texto(fila.PosiblesCausas),
            recomendaciones: texto(fila.Recomendaciones),
            manoObraEstimadaHoras: numero(fila.ManoObraEstimadaHoras),
            tiempoEstimadoReparacion: texto(fila.TiempoEstimadoReparacion),
            costoEstimado: numero(fila.CostoEstimado),
            estadoDiagnosticoId: fila.EstadoDiagnosticoID,
            estado: texto(fila.Estado),
            servicios: (JSON.parse(fila.Servicios ?? '[]') as ServicioDelDiagnostico[]).map((item) => ({
                id: item.id,
                nombre: item.nombre,
                codigoInterno: item.codigoInterno,
                precioVigente: Number(item.precioVigente)
            })),
            repuestos: (JSON.parse(fila.Repuestos ?? '[]') as RepuestoDelDiagnostico[]).map((item) => ({
                id: item.id,
                nombre: item.nombre,
                codigoInterno: item.codigoInterno,
                cantidad: Number(item.cantidad),
                precioVigente: Number(item.precioVigente),
                existenciaDisponible: Number(item.existenciaDisponible)
            })),
            mecanicos: (JSON.parse(fila.Mecanicos ?? '[]') as MecanicoDelDiagnostico[]).map((item) => ({
                id: item.id,
                nombre: item.nombre,
                especialidad: item.especialidad ?? null
            }))
        };
    }

    /** La lista, con los filtros que el #59 necesita. Las tres listas vienen anidadas. */
    async listar(filtros: FiltrosDeDiagnosticos = {}): Promise<DiagnosticoRespuesta[]> {
        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Listar @0, @1, @2, @3, @4, @5', [
            null,
            filtros.recepcionId ?? null,
            filtros.estadoDiagnosticoId ?? null,
            filtros.vehiculoId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<DiagnosticoRespuesta> {
        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_DIAGNOSTICO_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Alta por `sp_Diagnosticos_Insertar` (criterios 5 y 6).
     *
     * Las tres listas viajan como **JSON en un parámetro**, no en una llamada por renglón: así los
     * cuatro `INSERT` quedan en la misma transacción del procedimiento. Es el patrón del #53.
     *
     * Ni el estado ni la lista de mecánicos completa viajan: el estado lo fija el criterio 5, y el
     * responsable lo agrega el procedimiento a `MecanicosXDiagnosticos` para que un diagnóstico
     * nunca aparezca «sin mecánicos» teniendo uno.
     */
    async crear(datos: CrearDiagnosticoDto): Promise<DiagnosticoRespuesta> {
        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12', [
            datos.recepcionId,
            datos.empleadoResponsableId,
            datos.problemasEncontrados.trim(),
            datos.fechaHora ?? null,
            datos.pruebasRealizadas?.trim() || null,
            datos.posiblesCausas?.trim() || null,
            datos.recomendaciones?.trim() || null,
            datos.manoObraEstimadaHoras ?? null,
            datos.tiempoEstimadoReparacion?.trim() || null,
            datos.costoEstimado ?? null,
            datos.servicios && datos.servicios.length > 0 ? JSON.stringify(datos.servicios) : null,
            datos.repuestos && datos.repuestos.length > 0 ? JSON.stringify(datos.repuestos) : null,
            datos.mecanicos && datos.mecanicos.length > 0 ? JSON.stringify(datos.mecanicos) : null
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
             * El 50801 pasa el mensaje del procedimiento: el alta lo lanza con el literal exacto del
             * criterio 5, y los puentes lo usan para decir *qué* línea está mal. Misma corrección
             * que hizo el #50.
             */
            if (numero === 50801) {
                throw new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50802) {
                throw new NotFoundException(MENSAJE_DIAGNOSTICO_INEXISTENTE);
            }

            if (numero === 50803) {
                throw new BadRequestException(message ?? MENSAJE_RECEPCION_INEXISTENTE);
            }

            if (numero === 50804) {
                throw new BadRequestException(message ?? MENSAJE_EMPLEADO_INVALIDO);
            }

            if (numero === 50805) {
                throw new BadRequestException(message ?? MENSAJE_CATALOGO_INVALIDO);
            }

            if (numero === 50806) {
                throw new BadRequestException(message ?? MENSAJE_ESTADO_INVALIDO);
            }

            /* Las máquinas de estado del #56 al #58. 409: conflicto con el estado, no dato inválido. */
            if (numero === 50807 || numero === 50808) {
                throw new ConflictException(message ?? 'El cambio solicitado no está permitido.');
            }

            throw error;
        }
    }
}
