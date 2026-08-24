import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarVehiculoDto } from './dto/actualizar-vehiculo.dto';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CATALOGO_INVALIDO, MENSAJE_CLIENTE_INVALIDO, MENSAJE_PLACA_O_VIN_REPETIDO, MENSAJE_VEHICULO_CON_INFORMACION, MENSAJE_VEHICULO_INEXISTENTE } from './mensajes';
import { enIsoUtc } from '../../common/fechas';

/**
 * Forma que consume el front. Trae el **id y el texto** de cada catálogo: el id para el
 * desplegable al editar, el texto para la grilla. Si sólo viajaran los ids, la grilla
 * tendría que resolver seis nombres por fila.
 */
export interface VehiculoRespuesta {
    id: number;
    clienteId: number;
    clienteNombre: string;
    placa: string;
    vin: string | null;
    marcaId: number;
    marca: string | null;
    modeloId: number;
    modelo: string | null;
    anio: number | null;
    tipoVehiculoId: number;
    tipoVehiculo: string | null;
    tipoCombustibleId: number;
    tipoCombustible: string | null;
    categoriaVehiculoId: number;
    categoriaVehiculo: string | null;
    color: string | null;
    cilindraje: string | null;
    kilometrajeActual: number | null;
    observaciones: string | null;
    activo: boolean;
    /** ISO 8601 con `Z`. La pone la base con su DEFAULT; la API nunca la escribe. */
    fechaIngresoRegistro: string | null;
}

/** Una opción de desplegable. La misma forma para los cinco catálogos. */
export interface OpcionDeCatalogo {
    id: number;
    nombre: string;
    activo: boolean;
}

/** Un modelo además sabe de qué marca es, para el filtro del criterio 2. */
export interface OpcionDeModelo extends OpcionDeCatalogo {
    marcaId: number;
}

/**
 * Los cinco desplegables del diálogo, en una sola respuesta. Vienen juntos porque el
 * procedimiento los trae juntos: cinco recordsets no llegan a la API, así que viajan como
 * cinco columnas JSON de una sola fila.
 */
export interface CatalogosDeVehiculos {
    marcas: OpcionDeCatalogo[];
    modelos: OpcionDeModelo[];
    tipos: OpcionDeCatalogo[];
    combustibles: OpcionDeCatalogo[];
    categorias: OpcionDeCatalogo[];
}

/* --- Historial del vehículo (#47). Sólo lectura. --- */

/**
 * Una línea de servicio o de repuesto. `precioUnitario` es **el de la línea**, no el del
 * catálogo de hoy: es lo que pide el criterio 4 del #47, y ya está guardado así en la base.
 */
export interface LineaDeOrden {
    id: number;
    /** Nombre del servicio o del repuesto, resuelto por el `JOIN`. */
    descripcion: string | null;
    /** Sólo los repuestos lo traen. */
    codigoInterno?: string | null;
    cantidad: number;
    /** **El precio aplicado en ese momento.** Ver el criterio 4. */
    precioUnitario: number;
    subtotal: number;
}

export interface CambioDeEstado {
    id: number;
    estado: string | null;
    fecha: string | null;
    observaciones: string | null;
}

/** Una orden del historial, **con su detalle completo** ya cargado (criterio 2). */
export interface OrdenDelHistorial {
    id: number;
    codigo: string;
    fechaApertura: string | null;
    fechaEstimadaEntrega: string | null;
    prioridad: string;
    observaciones: string | null;
    estado: string | null;
    /** Suma del detalle. `null` cuando la orden no tiene ninguno — no es `0`. */
    total: number | null;
    servicios: LineaDeOrden[];
    repuestos: LineaDeOrden[];
    estados: CambioDeEstado[];
}

export interface DiagnosticoDelHistorial {
    id: number;
    fecha: string | null;
    problemasEncontrados: string | null;
    pruebasRealizadas: string | null;
    posiblesCausas: string | null;
    recomendaciones: string | null;
    manoObraEstimadaHoras: number | null;
    tiempoEstimadoReparacion: string | null;
    costoEstimado: number | null;
    estado: string | null;
    responsable: string | null;
    codigoRecepcion: string;
}

/**
 * Un punto de la serie de kilometraje. **Derivado de `Recepciones`**: no hay tabla de
 * historial de kilometraje en el esquema, y `Vehiculos.KilometrajeActual` se sobrescribe.
 */
export interface KilometrajeRegistrado {
    recepcionId: number;
    codigoRecepcion: string;
    fecha: string | null;
    kilometraje: number;
}

/** Los cinco bloques del criterio 1, todos de más reciente a más antiguo. */
export interface HistorialDelVehiculo {
    /** Órdenes con sus servicios, repuestos y cambios de estado. */
    ordenes: OrdenDelHistorial[];
    diagnosticos: DiagnosticoDelHistorial[];
    /** La serie derivada de las recepciones. Vacía si ninguna anotó el dato. */
    kilometrajes: KilometrajeRegistrado[];
    /** El de la ficha del vehículo: el único que existe sin recepciones. */
    kilometrajeActual: number | null;
}

/** Fila de `Vehiculos` tal cual la devuelve `sp_Vehiculos_Listar`. */
interface FilaVehiculo {
    VehiculoID: number;
    ClienteID: number;
    ClienteNombre: string;
    Placa: string;
    VIN: string | null;
    MarcaID: number;
    Marca: string | null;
    ModeloID: number;
    Modelo: string | null;
    Anio: number | null;
    TipoVehiculoID: number;
    TipoVehiculo: string | null;
    TipoCombustibleID: number;
    TipoCombustible: string | null;
    CategoriaVehiculoID: number;
    CategoriaVehiculo: string | null;
    Color: string | null;
    Cilindraje: string | null;
    KilometrajeActual: number | null;
    Observaciones: string | null;
    FechaIngresoRegistro: Date | null;
    Estado: boolean;
}

/* --- Las filas crudas del historial, tal cual salen del procedimiento. --- */

interface FilaLineaJson {
    ServicioXOrdenTrabajoID?: number;
    RepuestoXOrdenTrabajoID?: number;
    Servicio?: string | null;
    Repuesto?: string | null;
    CodigoInterno?: string | null;
    Cantidad: number | string;
    PrecioUnitario: number | string;
    Subtotal: number | string;
}

interface FilaCambioEstadoJson {
    HistorialEstadoOrdenTrabajoID: number;
    Estado: string | null;
    FechaHora: string | null;
    Observaciones: string | null;
}

interface FilaOrdenJson {
    OrdenTrabajoID: number;
    CodigoOrdenTrabajo: string;
    FechaApertura: string | null;
    FechaEstimadaEntrega: string | null;
    Prioridad: string;
    Observaciones: string | null;
    Estado: string | null;
    Total: number | string | null;
    Servicios: FilaLineaJson[];
    Repuestos: FilaLineaJson[];
    Estados: FilaCambioEstadoJson[];
}

interface FilaDiagnosticoJson {
    DiagnosticoID: number;
    FechaHora: string | null;
    ProblemasEncontrados: string | null;
    PruebasRealizadas: string | null;
    PosiblesCausas: string | null;
    Recomendaciones: string | null;
    ManoObraEstimadaHoras: number | string | null;
    TiempoEstimadoReparacion: string | null;
    CostoEstimado: number | string | null;
    Estado: string | null;
    Responsable: string | null;
    CodigoRecepcion: string;
}

interface FilaKilometrajeJson {
    RecepcionID: number;
    CodigoRecepcion: string;
    Fecha: string | null;
    Kilometraje: number | string;
}

interface FilaHistorial {
    Ordenes: string;
    Diagnosticos: string;
    Kilometrajes: string;
    KilometrajeActual: number | null;
}

/**
 * ISO 8601 con `Z`, o `null`. Un solo lugar para la conversión, por lo que costó el #31: la
 * base guarda en UTC, la conexión lleva `useUTC: true`, y el navegador formatea con
 * `toLocaleString()`.
 */
/*
 * Las fechas que viajan dentro de un `FOR JSON PATH` llegan **sin zona**, y tomarlas como
 * hora local corría el valor seis horas. Ver `common/fechas.ts`.
 */
const enIso = enIsoUtc;

/**
 * El texto que redactó el `THROW` del procedimiento, para los errores cuyo mensaje es el
 * útil —los cinco catálogos dicen **cuál** falla—. Mismo motivo que en `ClientesService`.
 */
function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Todo lo que este servicio hace contra `Vehiculos` pasa por los procedimientos de
 * `sql/procedimientos/vehiculos.sql` (criterio 6 del #44): las escrituras y también las
 * lecturas, porque los procedimientos resuelven el texto de los cinco catálogos con sus
 * `JOIN` y el repositorio lo haría con una consulta por fila.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class VehiculosService {
    constructor(private readonly dataSource: DataSource) {}

    private deFila(fila: FilaVehiculo): VehiculoRespuesta {
        return {
            id: fila.VehiculoID,
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            placa: fila.Placa,
            vin: fila.VIN,
            marcaId: fila.MarcaID,
            marca: fila.Marca,
            modeloId: fila.ModeloID,
            modelo: fila.Modelo,
            anio: fila.Anio,
            tipoVehiculoId: fila.TipoVehiculoID,
            tipoVehiculo: fila.TipoVehiculo,
            tipoCombustibleId: fila.TipoCombustibleID,
            tipoCombustible: fila.TipoCombustible,
            categoriaVehiculoId: fila.CategoriaVehiculoID,
            categoriaVehiculo: fila.CategoriaVehiculo,
            color: fila.Color,
            cilindraje: fila.Cilindraje,
            kilometrajeActual: fila.KilometrajeActual,
            observaciones: fila.Observaciones,
            activo: Boolean(fila.Estado),
            fechaIngresoRegistro: fila.FechaIngresoRegistro ? new Date(fila.FechaIngresoRegistro).toISOString() : null
        };
    }

    /**
     * La lista completa, por `sp_Vehiculos_Listar`. **No filtra por estado**: un vehículo
     * desactivado sigue visible con su tag, igual que un cliente (#41).
     *
     * **No filtra ni pagina**: el buscador es del cliente, porque PrimeReact resuelve los
     * acentos de los dos lados y en SQL Server eso dependería del *collation* — es la
     * decisión que explicó el #42.
     */
    async listar(clienteId?: number): Promise<VehiculoRespuesta[]> {
        const filas: FilaVehiculo[] = await this.ejecutar('EXEC sp_Vehiculos_Listar @0, @1', [null, clienteId ?? null]);

        return filas.map((fila) => this.deFila(fila));
    }

    /**
     * La fila suelta, por `sp_Vehiculos_Obtener` (criterio 6 del #46), que **delega** en
     * `sp_Vehiculos_Listar`: una sola consulta con sus seis `JOIN`, y las dos lecturas
     * devuelven la misma forma para que haya un solo `deFila`.
     *
     * El 404 lo decide acá y no el procedimiento: un `THROW` dentro de `sp_Vehiculos_Listar`
     * rompería el listado, y el que sabe que la lectura era de una sola fila es este método.
     */
    async obtener(id: number): Promise<VehiculoRespuesta> {
        const filas: FilaVehiculo[] = await this.ejecutar('EXEC sp_Vehiculos_Obtener @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_VEHICULO_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Los cinco desplegables del criterio 1, en una sola llamada.
     *
     * **Sólo los activos**, más el valor ya asignado cuando se está editando: es la regla
     * que el #41 dejó escrita —`activos ∪ { el ya asignado }`— y el `@VehiculoID` es la
     * mitad del `∪`. Sin él, editar un vehículo cuya marca se desactivó después abriría el
     * formulario con el campo en blanco y guardar lo cambiaría por otra marca.
     */
    async listarCatalogos(vehiculoId?: number): Promise<CatalogosDeVehiculos> {
        const filas: { Marcas: string; Modelos: string; Tipos: string; Combustibles: string; Categorias: string }[] = await this.ejecutar(
            'EXEC sp_Vehiculos_ListarCatalogos @0',
            [vehiculoId ?? null]
        );

        const fila = filas[0];
        const leer = <T>(json: string | undefined): T[] => JSON.parse(json ?? '[]') as T[];

        return {
            marcas: leer<OpcionDeCatalogo>(fila?.Marcas),
            modelos: leer<OpcionDeModelo>(fila?.Modelos),
            tipos: leer<OpcionDeCatalogo>(fila?.Tipos),
            combustibles: leer<OpcionDeCatalogo>(fila?.Combustibles),
            categorias: leer<OpcionDeCatalogo>(fila?.Categorias)
        };
    }

    /**
     * Alta por `sp_Vehiculos_Insertar` (criterios 5 y 6 del #44).
     *
     * El procedimiento devuelve la fila creada con el texto de sus catálogos ya resuelto,
     * así que no hace falta una segunda lectura. `FechaIngresoRegistro` no viaja: la pone
     * la base.
     */
    async crear(datos: CrearVehiculoDto): Promise<VehiculoRespuesta> {
        const filas: FilaVehiculo[] = await this.ejecutar(
            'EXEC sp_Vehiculos_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13',
            [
                datos.clienteId,
                datos.placa.trim(),
                datos.marcaId,
                datos.modeloId,
                datos.tipoVehiculoId,
                datos.tipoCombustibleId,
                datos.categoriaVehiculoId,
                datos.vin?.trim() || null,
                datos.anio ?? null,
                datos.color?.trim() || null,
                datos.cilindraje?.trim() || null,
                datos.kilometrajeActual ?? null,
                datos.observaciones?.trim() || null,
                datos.activo ?? true
            ]
        );

        return this.deFila(filas[0]);
    }

    /**
     * Edición por `sp_Vehiculos_Actualizar` (criterios 1 y 6 del #45).
     *
     * Un PATCH parcial **no pisa** los campos que no viajan: el procedimiento deja como está
     * toda columna cuyo parámetro llegue en NULL.
     *
     * Los cuatro opcionales de texto distinguen «no vino» (`undefined` → NULL → se conserva)
     * de «vino vacío» (`''` → se limpia), que es la única forma de quitarle el VIN a un
     * vehículo que ya lo tenía.
     *
     * Los **numéricos** no tienen cadena vacía, así que `null` explícito activa el
     * interruptor `@LimpiarAnio` / `@LimpiarKilometraje` del procedimiento. Ojo con el
     * `hasOwnProperty`: `datos.anio === null` sólo distingue «mandó null» de «no mandó nada»
     * si se pregunta por la **presencia** de la clave, y `undefined` en JSON llega como clave
     * ausente.
     *
     * `activo` no está en el DTO: el estado va por `cambiarEstado`.
     */
    async actualizar(id: number, cambios: ActualizarVehiculoDto): Promise<VehiculoRespuesta> {
        /** `undefined` → NULL (conservar); `''` → cadena vacía (limpiar). */
        const texto = (valor: string | undefined): string | null => (valor === undefined ? null : valor.trim());

        const limpiaAnio = Object.prototype.hasOwnProperty.call(cambios, 'anio') && cambios.anio === null;
        const limpiaKilometraje = Object.prototype.hasOwnProperty.call(cambios, 'kilometrajeActual') && cambios.kilometrajeActual === null;

        const filas: FilaVehiculo[] = await this.ejecutar(
            'EXEC sp_Vehiculos_Actualizar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15',
            [
                id,
                cambios.clienteId ?? null,
                cambios.placa?.trim() ?? null,
                cambios.marcaId ?? null,
                cambios.modeloId ?? null,
                cambios.tipoVehiculoId ?? null,
                cambios.tipoCombustibleId ?? null,
                cambios.categoriaVehiculoId ?? null,
                texto(cambios.vin),
                cambios.anio ?? null,
                texto(cambios.color),
                texto(cambios.cilindraje),
                cambios.kilometrajeActual ?? null,
                texto(cambios.observaciones),
                limpiaAnio,
                limpiaKilometraje
            ]
        );

        return this.deFila(filas[0]);
    }

    /**
     * Activar o desactivar, por `sp_Vehiculos_CambiarEstado` (criterios 2 y 6 del #45).
     *
     * Su propio procedimiento y su propio endpoint, para que activar o desactivar no pueda
     * cambiarle de paso la placa al vehículo. Acá **no hay** regla de «no sobre uno mismo»:
     * un vehículo no tiene sesión.
     *
     * Desactivar no borra: el vehículo sigue en la grilla con su tag y su historial (#47) se
     * conserva completo. Lo único que cambia es que las pantallas de citas, recepciones y
     * órdenes no deben ofrecerlo para operaciones nuevas — criterio 3, y la regla está
     * escrita en `docs/CONTEXTO-DESARROLLO.md` §4.
     */
    async cambiarEstado(id: number, activo: boolean): Promise<VehiculoRespuesta> {
        const filas: FilaVehiculo[] = await this.ejecutar('EXEC sp_Vehiculos_CambiarEstado @0, @1', [id, activo]);

        return this.deFila(filas[0]);
    }

    /**
     * Borrado físico, por `sp_Vehiculos_Eliminar` (criterio 4 del #45).
     *
     * El procedimiento cuenta en las **cuatro** tablas que referencian a `Vehiculos` —citas,
     * recepciones, órdenes y cotizaciones— y rechaza el borrado con el literal del criterio
     * más el detalle de qué hay asociado. La alternativa —desactivarlo— la ofrece la pantalla
     * en el mismo diálogo donde da la noticia.
     */
    async eliminar(id: number): Promise<void> {
        await this.ejecutar('EXEC sp_Vehiculos_Eliminar @0', [id]);
    }

    /**
     * Historial del vehículo (#47), por `sp_Vehiculos_ListarHistorial`.
     *
     * **Un solo procedimiento y una sola llamada** para los cinco bloques del criterio 1, y
     * con el **detalle completo** de cada orden ya incluido: eso hace que el criterio 2 —ver
     * el detalle sin salir del contexto— salga sin un segundo procedimiento que contradiga el
     * criterio 6.
     *
     * El procedimiento devuelve una fila con tres columnas JSON, porque varios recordsets se
     * perderían: `query()` entrega sólo el primero.
     *
     * El 404 lo produce el `THROW 50403` del procedimiento, traducido por `ejecutar`.
     */
    async listarHistorial(id: number): Promise<HistorialDelVehiculo> {
        const filas: FilaHistorial[] = await this.ejecutar('EXEC sp_Vehiculos_ListarHistorial @0', [id]);
        const fila = filas[0];

        const leer = <T>(json: string | undefined): T[] => JSON.parse(json ?? '[]') as T[];

        /** `decimal` puede llegar como cadena; `null` tiene que sobrevivir como `null`. */
        const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

        /*
         * `FOR JSON PATH` **omite las claves nulas**: un diagnóstico sin `PruebasRealizadas`
         * no trae la clave, así que al parsear queda `undefined` y no `null`. Sin este
         * `?? null` el JSON de la API tendría campos ausentes donde el contrato promete
         * `string | null`, y el front tendría que manejar los dos casos.
         */
        const texto = (valor: string | null | undefined): string | null => valor ?? null;

        const linea = (fila: FilaLineaJson): LineaDeOrden => ({
            id: fila.ServicioXOrdenTrabajoID ?? fila.RepuestoXOrdenTrabajoID ?? 0,
            descripcion: fila.Servicio ?? fila.Repuesto ?? null,
            codigoInterno: fila.CodigoInterno ?? null,
            cantidad: Number(fila.Cantidad),
            precioUnitario: Number(fila.PrecioUnitario),
            subtotal: Number(fila.Subtotal)
        });

        return {
            ordenes: leer<FilaOrdenJson>(fila?.Ordenes).map((orden) => ({
                id: orden.OrdenTrabajoID,
                codigo: orden.CodigoOrdenTrabajo,
                fechaApertura: enIso(orden.FechaApertura),
                fechaEstimadaEntrega: enIso(orden.FechaEstimadaEntrega),
                prioridad: orden.Prioridad,
                observaciones: texto(orden.Observaciones),
                estado: texto(orden.Estado),
                total: numero(orden.Total),
                servicios: (orden.Servicios ?? []).map(linea),
                repuestos: (orden.Repuestos ?? []).map(linea),
                estados: (orden.Estados ?? []).map((cambio) => ({
                    id: cambio.HistorialEstadoOrdenTrabajoID,
                    estado: texto(cambio.Estado),
                    fecha: enIso(cambio.FechaHora),
                    observaciones: texto(cambio.Observaciones)
                }))
            })),
            diagnosticos: leer<FilaDiagnosticoJson>(fila?.Diagnosticos).map((diagnostico) => ({
                id: diagnostico.DiagnosticoID,
                fecha: enIso(diagnostico.FechaHora),
                problemasEncontrados: texto(diagnostico.ProblemasEncontrados),
                pruebasRealizadas: texto(diagnostico.PruebasRealizadas),
                posiblesCausas: texto(diagnostico.PosiblesCausas),
                recomendaciones: texto(diagnostico.Recomendaciones),
                manoObraEstimadaHoras: numero(diagnostico.ManoObraEstimadaHoras),
                tiempoEstimadoReparacion: texto(diagnostico.TiempoEstimadoReparacion),
                costoEstimado: numero(diagnostico.CostoEstimado),
                estado: texto(diagnostico.Estado),
                responsable: texto(diagnostico.Responsable),
                codigoRecepcion: diagnostico.CodigoRecepcion
            })),
            kilometrajes: leer<FilaKilometrajeJson>(fila?.Kilometrajes).map((punto) => ({
                recepcionId: punto.RecepcionID,
                codigoRecepcion: punto.CodigoRecepcion,
                fecha: enIso(punto.Fecha),
                kilometraje: Number(punto.Kilometraje)
            })),
            kilometrajeActual: numero(fila?.KilometrajeActual)
        };
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde. Las
     * validaciones también están en el DTO, pero el SP es la última palabra: si dos altas
     * simultáneas pasan el chequeo de placa, acá se convierte en un 409 y no en un 500.
     */
    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            if (numero === 50401) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50402) {
                throw new ConflictException(MENSAJE_PLACA_O_VIN_REPETIDO);
            }

            if (numero === 50403) {
                throw new NotFoundException(MENSAJE_VEHICULO_INEXISTENTE);
            }

            if (numero === 50404) {
                throw new BadRequestException(message ?? MENSAJE_CLIENTE_INVALIDO);
            }

            /*
             * El mensaje del procedimiento dice **cuál** de los cinco catálogos falla —o que
             * el modelo no es de la marca elegida—, así que se pasa tal cual: 'un catálogo
             * es inválido' no le sirve a nadie para arreglarlo.
             */
            if (numero === 50405) {
                throw new BadRequestException(message ?? MENSAJE_CATALOGO_INVALIDO);
            }

            /*
             * Criterio 4 del #45: el mensaje del SP ya trae **qué** hay asociado —lo cuenta
             * para decidir el rechazo—, así que se pasa tal cual. Reescribirlo acá obligaría
             * a repetir las cuatro consultas que el procedimiento ya hizo.
             */
            if (numero === 50406) {
                throw new BadRequestException(message ?? MENSAJE_VEHICULO_CON_INFORMACION);
            }

            throw error;
        }
    }
}
