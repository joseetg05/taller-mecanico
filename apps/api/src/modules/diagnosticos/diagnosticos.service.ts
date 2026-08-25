import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarDiagnosticoDto, CambiarEstadoDiagnosticoDto } from './dto/actualizar-diagnostico.dto';
import { RechazarDiagnosticoDto } from './dto/rechazar-diagnostico.dto';
import { CrearDiagnosticoDto } from './dto/crear-diagnostico.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_APROBACION,
    ACCION_RECHAZO,
    ACCION_CAMBIO_DE_ESTADO,
    ACCION_MODIFICACION,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CATALOGO_INVALIDO,
    MENSAJE_DIAGNOSTICO_INEXISTENTE,
    MENSAJE_EMPLEADO_INVALIDO,
    MENSAJE_ESTADO_INVALIDO,
    MENSAJE_NO_MODIFICABLE,
    MENSAJE_RECEPCION_INEXISTENTE,
    MENSAJE_NO_COTIZABLE,
    MENSAJE_NO_RECHAZABLE,
    MENSAJE_SOLO_FINALIZADO,
    MODULO_BITACORA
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

/**
 * Un evento del historial de estados (#56, criterio 4).
 *
 * **Sale de `Bitacoras`, no de `Diagnosticos`**: la tabla no tiene columnas de «quién cambió el
 * estado» ni «cuándo». `Cotizaciones` sí las tiene (`UsuarioResuelveID`, `FechaResolucion`), así que
 * el esquema lo previó para una y no para la otra.
 */
export interface EventoDeDiagnostico {
    id: number;
    fecha: string | null;
    accion: string | null;
    descripcion: string | null;
    usuarioId: number;
    /** El nombre del empleado si el usuario lo tiene; si no, el nombre de usuario. */
    usuarioNombre: string | null;
}

export interface FiltrosDeDiagnosticos {
    recepcionId?: number;
    estadoDiagnosticoId?: number;
    vehiculoId?: number;
    desde?: string;
    hasta?: string;
    /**
     * El mecánico (#59, criterio 2). Filtra por **el responsable o cualquiera de los asignados**: si
     * sólo mirara al responsable, «los diagnósticos de Ana» dejaría afuera los que Ana trabajó sin
     * ser la responsable.
     */
    empleadoId?: number;
}

/** Órdenes que entiende `sp_Diagnosticos_Listar` (#292). */
export const ORDENES_DE_DIAGNOSTICOS = ['fecha', 'fecha_desc', 'cliente', 'cliente_desc', 'estado', 'estado_desc'] as const;
export type OrdenDeDiagnosticos = (typeof ORDENES_DE_DIAGNOSTICOS)[number];

export interface FiltrosDeDiagnosticosPaginados extends FiltrosDeDiagnosticos {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: OrdenDeDiagnosticos;
}

export interface PaginaDeDiagnosticos {
    items: DiagnosticoRespuesta[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

const PAGINA_POR_DEFECTO = 1;
const TAMANIO_POR_DEFECTO = 25;
/** Explícito y grande: preserva el comportamiento de `listar()` de antes del #292 (sin paginar). */
const TAMANIO_SIN_PAGINAR = 5000;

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
const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

/**
 * Todo pasa por los procedimientos de `sql/procedimientos/diagnosticos.sql` (criterio 6).
 *
 * El alta toca **cuatro tablas** —la cabecera y los tres puentes— y la transacción vive en el
 * procedimiento, no acá: es lo que el criterio 6 pide y lo que el #53 ya resolvió igual.
 */
@Injectable()
export class DiagnosticosService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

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
        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10', [
            null,
            filtros.recepcionId ?? null,
            filtros.estadoDiagnosticoId ?? null,
            filtros.vehiculoId ?? null,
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
     * #292 (RF-078/TRV-03): la grilla lazy de la pantalla de diagnósticos. Búsqueda, orden y
     * paginación resueltos por `sp_Diagnosticos_Listar` en la base.
     */
    async listarPaginado(filtros: FiltrosDeDiagnosticosPaginados = {}): Promise<PaginaDeDiagnosticos> {
        const pagina = filtros.pagina ?? PAGINA_POR_DEFECTO;
        const tamanioPagina = filtros.tamanioPagina ?? TAMANIO_POR_DEFECTO;

        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10', [
            null,
            filtros.recepcionId ?? null,
            filtros.estadoDiagnosticoId ?? null,
            filtros.vehiculoId ?? null,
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

    /**
     * El catálogo de estados con **los ids reales de la base** (#59).
     *
     * La pantalla los necesita para dos cosas: el filtro por estado del criterio 2 y los botones de
     * transición del #56. Los tomaba de una constante del front numerada 1..5, y en la base son los
     * `IDENTITY` que quedaron al sembrarlos —3..7—, así que pedía un estado y recibía otro.
     */
    async listarEstados(): Promise<{ id: number; nombre: string; activo: boolean }[]> {
        const filas: { Id: number; Nombre: string; Estado: boolean }[] = await this.ejecutar('EXEC sp_Diagnosticos_ListarEstados', []);

        return filas.map((fila) => ({ id: fila.Id, nombre: fila.Nombre, activo: Boolean(fila.Estado) }));
    }

    /**
     * El detalle (#59, criterios 3 y 6), por `sp_Diagnosticos_Obtener` — que **delega** en
     * `sp_Diagnosticos_Listar`: una sola consulta con sus cinco `JOIN` y sus tres listas.
     */
    async obtener(id: number): Promise<DiagnosticoRespuesta> {
        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Obtener @0', [id]);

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

    /**
     * Edición por `sp_Diagnosticos_Actualizar` (#56, criterios 1, 2 y 6).
     *
     * El procedimiento valida **primero el estado**: un diagnóstico aprobado o rechazado no se
     * modifica, y ese rechazo llega como 409 con el literal del criterio 2. Es la primera edición
     * del proyecto que se rechaza por la **situación** del registro y no por sus datos.
     *
     * Las tres listas se mandan **completas o no se mandan**: `undefined` las deja como están y `[]`
     * las vacía. Sin esa distinción no habría forma de quitar el último repuesto.
     *
     * La modificación se audita porque el diagnóstico es un documento que respalda una cotización:
     * saber que alguien le cambió el costo estimado después de que el cliente lo vio importa.
     */
    async actualizar(id: number, cambios: ActualizarDiagnosticoDto, usuarioId: number, direccionIp: string | null): Promise<DiagnosticoRespuesta> {
        /** `undefined` → NULL (conservar); `''` → cadena vacía (limpiar). */
        const texto = (valor: string | undefined): string | null => (valor === undefined ? null : valor.trim());

        /** `undefined` → NULL (no tocar la lista); un arreglo → JSON, incluido `[]` (vaciarla). */
        const lista = (valor: unknown[] | undefined): string | null => (valor === undefined ? null : JSON.stringify(valor));

        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_Actualizar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11', [
            id,
            cambios.empleadoResponsableId ?? null,
            cambios.problemasEncontrados?.trim() ?? null,
            texto(cambios.pruebasRealizadas),
            texto(cambios.posiblesCausas),
            texto(cambios.recomendaciones),
            cambios.manoObraEstimadaHoras ?? null,
            texto(cambios.tiempoEstimadoReparacion),
            cambios.costoEstimado ?? null,
            lista(cambios.servicios),
            lista(cambios.repuestos),
            lista(cambios.mecanicos)
        ]);

        const actualizado = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_MODIFICACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Diagnosticos',
            registroAfectadoId: id,
            valoresNuevos: JSON.stringify({ costoEstimado: actualizado.costoEstimado, servicios: actualizado.servicios.length, repuestos: actualizado.repuestos.length }),
            descripcion: `Diagnóstico de ${actualizado.codigoRecepcion} modificado.`
        });

        return actualizado;
    }

    /**
     * Cambio de estado (#56, criterios 3 y 4), por `sp_Diagnosticos_CambiarEstado`.
     *
     * El procedimiento sólo mueve entre `Pendiente`, `En revisión` y `Finalizado`: la aprobación
     * (#57) y el rechazo (#58) tienen su propio proceso, y el intento por acá se rechaza con un
     * mensaje que dice por dónde van. Si no, esos dos tiquetes serían una formalidad evitable con el
     * endpoint genérico — el problema que el #36 resolvió cerrando el `PATCH` general.
     *
     * **El «quién y cuándo» del criterio 4 se escribe acá**, en `Bitacoras`, porque
     * `Diagnosticos` no tiene esas columnas. El usuario y la IP los conoce la petición, no la base.
     */
    async cambiarEstado(id: number, datos: CambiarEstadoDiagnosticoDto, usuarioId: number, direccionIp: string | null): Promise<DiagnosticoRespuesta> {
        /* El estado anterior se lee **antes**: después del UPDATE ya no existe. */
        const anterior = await this.obtener(id);

        const filas: FilaDiagnostico[] = await this.ejecutar('EXEC sp_Diagnosticos_CambiarEstado @0, @1', [id, datos.estadoDiagnosticoId]);

        const actualizado = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CAMBIO_DE_ESTADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Diagnosticos',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
            valoresNuevos: JSON.stringify({ estado: actualizado.estado }),
            descripcion: `Diagnóstico de ${actualizado.codigoRecepcion}: ${anterior.estado} -> ${actualizado.estado}`
        });

        return actualizado;
    }

    /**
     * Aprobación (#57, criterios 3 a 6), por `sp_Diagnosticos_Aprobar`.
     *
     * **La bitácora va en la misma transacción que el cambio de estado**, y con
     * `registrarObligatorio` en vez de `registrar`. Es la excepción a la regla del proyecto —auditar
     * es best-effort en todo el resto— y por el mismo motivo que el #29 la hizo con las contraseñas:
     * el «usuario, fecha y hora» que el criterio 4 pide **sólo existe en la bitácora**, porque
     * `Diagnosticos` no tiene esas columnas.
     *
     * Si el registro se perdiera, quedaría **un diagnóstico aprobado sin responsable** — y ese dato
     * es el que respalda la cotización que viene después (#60). Es preferible que la aprobación
     * falle y se reintente.
     *
     * El procedimiento **no abre transacción propia**: corre dentro de esta, que es la que abarca el
     * `UPDATE` y el `INSERT` de la bitácora.
     */
    async aprobar(id: number, usuarioId: number, direccionIp: string | null): Promise<DiagnosticoRespuesta> {
        /*
         * El estado anterior se lee **antes** de la transacción: es lo que va a `ValoresAnteriores`, y
         * leerlo adentro no cambiaría nada porque nadie más lo escribió todavía.
         */
        const anterior = await this.obtener(id);

        return this.dataSource.transaction(async (manager) => {
            let filas: FilaDiagnostico[];

            try {
                filas = (await manager.query('EXEC sp_Diagnosticos_Aprobar @0', [id])) as FilaDiagnostico[];
            } catch (error) {
                /*
                 * El `catch` con `traducir` y no `ejecutar`: `ejecutar` usa `this.dataSource` y acá la
                 * sentencia tiene que ir por el `manager` de la transacción, o el `UPDATE` quedaría
                 * fuera de ella y la atomicidad se perdería sin que nada lo avise.
                 */
                throw this.traducir(error);
            }

            const aprobado = this.deFila(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_APROBACION,
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'Diagnosticos',
                    registroAfectadoId: id,
                    valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
                    valoresNuevos: JSON.stringify({ estado: aprobado.estado }),
                    descripcion: `Diagnóstico de ${aprobado.codigoRecepcion} aprobado. Costo estimado: ${aprobado.costoEstimado ?? 'sin definir'}.`
                },
                manager
            );

            return aprobado;
        });
    }

    /**
     * Rechazo del cliente (#58, criterios 1 a 6), por `sp_Diagnosticos_RegistrarRechazo`.
     *
     * **Simétrico a `aprobar` a propósito**: la misma transacción, el mismo
     * `registrarObligatorio`, el mismo motivo. Si los dos se resolvieran distinto, el módulo quedaría
     * con dos formas de contar la misma historia.
     *
     * Y por la misma razón que el #57 la auditoría es obligatoria: **el motivo y el «quién» que el
     * criterio 2 pide guardar sólo existen en `Bitacoras`** —`Diagnosticos` no tiene esas columnas—.
     * Perder el registro dejaría un diagnóstico rechazado sin explicación, y esa explicación es lo
     * único que dice por qué el trabajo no se hizo.
     */
    async registrarRechazo(id: number, datos: RechazarDiagnosticoDto, usuarioId: number, direccionIp: string | null): Promise<DiagnosticoRespuesta> {
        const anterior = await this.obtener(id);
        const motivo = datos.motivo.trim();

        return this.dataSource.transaction(async (manager) => {
            let filas: FilaDiagnostico[];

            try {
                filas = (await manager.query('EXEC sp_Diagnosticos_RegistrarRechazo @0, @1', [id, motivo])) as FilaDiagnostico[];
            } catch (error) {
                throw this.traducir(error);
            }

            const rechazado = this.deFila(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_RECHAZO,
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'Diagnosticos',
                    registroAfectadoId: id,
                    valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
                    valoresNuevos: JSON.stringify({ estado: rechazado.estado }),
                    /* El motivo va en la descripción: es el campo que se lee sin parsear JSON. */
                    descripcion: `Diagnóstico de ${rechazado.codigoRecepcion} rechazado por el cliente. Motivo: ${motivo}`
                },
                manager
            );

            return rechazado;
        });
    }

    /**
     * El historial de estados (#56, criterio 4), leído de `Bitacoras`.
     *
     * Es la otra mitad de esa decisión: si el «quién y cuándo» vive en la bitácora, la pantalla
     * necesita poder leerlo — o el criterio se cumpliría «en algún lugar del sistema» y no donde el
     * usuario mira.
     */
    async listarHistorial(id: number): Promise<EventoDeDiagnostico[]> {
        /* Que el diagnóstico exista: un historial vacío de algo inexistente sería un 200 mentiroso. */
        await this.obtener(id);

        const filas: { BitacoraID: number; FechaHora: Date | null; Accion: string | null; Descripcion: string | null; UsuarioID: number; UsuarioNombre: string | null }[] =
            await this.ejecutar('EXEC sp_Diagnosticos_ListarHistorialDeEstados @0', [id]);

        return filas.map((fila) => ({
            id: fila.BitacoraID,
            fecha: enIso(fila.FechaHora),
            accion: fila.Accion,
            descripcion: fila.Descripcion,
            usuarioId: fila.UsuarioID,
            usuarioNombre: fila.UsuarioNombre
        }));
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde.
     *
     * Está separado de `ejecutar` porque `aprobar` corre su sentencia por el `manager` de una
     * transacción y necesita la misma traducción: si el mapeo viviera sólo dentro del `try` de
     * `ejecutar`, la aprobación devolvería un 500 con el texto crudo del motor.
     */
    private traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /*
         * El 50801 pasa el mensaje del procedimiento: el alta lo lanza con el literal exacto del
         * criterio 5 del #55, y los puentes lo usan para decir *qué* línea está mal. Misma
         * corrección que hizo el #50.
         */
        if (numero === 50801) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (numero === 50802) {
            return new NotFoundException(MENSAJE_DIAGNOSTICO_INEXISTENTE);
        }

        if (numero === 50803) {
            return new BadRequestException(message ?? MENSAJE_RECEPCION_INEXISTENTE);
        }

        if (numero === 50804) {
            return new BadRequestException(message ?? MENSAJE_EMPLEADO_INVALIDO);
        }

        if (numero === 50805) {
            return new BadRequestException(message ?? MENSAJE_CATALOGO_INVALIDO);
        }

        if (numero === 50806) {
            return new BadRequestException(message ?? MENSAJE_ESTADO_INVALIDO);
        }

        /*
         * Las máquinas de estado del #56 al #58. **409 y no 400**: el dato está bien formado, el
         * conflicto es con la situación del diagnóstico.
         *
         * El mensaje del procedimiento se pasa tal cual porque dice **qué** transición se intentó o
         * **por dónde** va la que se pidió (la aprobación es del #57, el rechazo del #58). Un texto
         * genérico mandaría a buscar un bug que no existe.
         */
        if (numero === 50807) {
            return new ConflictException(message ?? 'El cambio de estado solicitado no está permitido.');
        }

        if (numero === 50808) {
            return new ConflictException(message ?? MENSAJE_NO_MODIFICABLE);
        }

        /* Criterio 3 del #57: sólo se aprueba desde `'Finalizado'`. */
        if (numero === 50809) {
            return new ConflictException(message ?? MENSAJE_SOLO_FINALIZADO);
        }

        /* §2.d del #58: sólo se rechaza desde `'Finalizado'` o `'Aprobado'`. */
        if (numero === 50810) {
            return new ConflictException(message ?? MENSAJE_NO_RECHAZABLE);
        }

        /*
         * Criterio 3 del #58, que **se aplica en el #60**: cotizar un diagnóstico rechazado o no
         * aprobado. El mapeo vive acá porque el procedimiento que lo lanza es de este módulo.
         */
        if (numero === 50811) {
            return new ConflictException(message ?? MENSAJE_NO_COTIZABLE);
        }

        return error;
    }
}