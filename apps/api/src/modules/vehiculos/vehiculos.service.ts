import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarVehiculoDto } from './dto/actualizar-vehiculo.dto';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CATALOGO_INVALIDO, MENSAJE_CLIENTE_INVALIDO, MENSAJE_PLACA_O_VIN_REPETIDO, MENSAJE_VEHICULO_CON_INFORMACION, MENSAJE_VEHICULO_INEXISTENTE } from './mensajes';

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
