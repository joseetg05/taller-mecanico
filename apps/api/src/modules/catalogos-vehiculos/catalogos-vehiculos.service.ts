import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CATALOGOS, ClaveDeCatalogo } from './catalogos.config';
import { ActualizarElementoDto, CrearElementoDto } from './dto/guardar-elemento.dto';
import { MENSAJE_MARCA_INVALIDA, MENSAJE_NOMBRE_REPETIDO, MENSAJE_NOMBRE_REQUERIDO, MENSAJE_REGISTRO_EN_USO, MENSAJE_REGISTRO_INEXISTENTE } from './mensajes';

/**
 * Un elemento de catálogo. La misma forma para los cinco: los procedimientos devuelven la PK
 * como `Id` justamente para eso —cada tabla la llama distinto, y `CategoriasVehiculos` usa
 * `CategoriaVehiculoID`—, así que el servicio no tiene que saber el nombre de ninguna.
 */
export interface ElementoDeCatalogo {
    id: number;
    nombre: string;
    activo: boolean;
    /** Sólo los modelos. */
    marcaId?: number;
    /** Sólo los modelos: el nombre de la marca, resuelto por el `JOIN`. */
    marca?: string | null;
}

/** Fila tal cual la devuelven los `sp_<Catalogo>_Listar`. */
interface FilaElemento {
    Id: number;
    Nombre: string;
    Estado: boolean;
    MarcaID?: number;
    Marca?: string | null;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Los cinco catálogos de vehículos (#48), todos por los procedimientos de
 * `sql/procedimientos/catalogos-vehiculos.sql`.
 *
 * **El nombre del procedimiento se compone; la consulta no.** `sp_<Entidad>_<Operacion>` sale
 * de `CATALOGOS`, que es una constante del código, y la clave que llega por la URL se valida
 * contra esa lista blanca **antes** de llegar acá. Los datos siempre viajan como parámetros.
 *
 * Eso es lo que separa esto del SQL dinámico que el criterio 6 del #39 prohíbe: no hay ningún
 * camino por el que algo que escriba el usuario termine dentro de la sentencia.
 */
@Injectable()
export class CatalogosVehiculosService {
    constructor(private readonly dataSource: DataSource) {}

    /** El prefijo del procedimiento para un catálogo. Sale de la constante, no de la URL. */
    private procedimiento(catalogo: ClaveDeCatalogo, operacion: string): string {
        return `sp_${CATALOGOS[catalogo].entidad}_${operacion}`;
    }

    private deFila(catalogo: ClaveDeCatalogo, fila: FilaElemento): ElementoDeCatalogo {
        const elemento: ElementoDeCatalogo = {
            id: fila.Id,
            nombre: fila.Nombre,
            activo: Boolean(fila.Estado)
        };

        // Los otros cuatro catálogos no tienen marca: no se agregan claves vacías.
        if (CATALOGOS[catalogo].exigeMarca) {
            elemento.marcaId = fila.MarcaID;
            elemento.marca = fila.Marca ?? null;
        }

        return elemento;
    }

    /**
     * La lista completa de un catálogo. **No filtra por estado**: la pantalla de
     * administración tiene que ver los inactivos para poder reactivarlos.
     *
     * El criterio 5 —no ofrecerlos en los desplegables de alta— lo resuelve
     * `sp_Vehiculos_ListarCatalogos` (#44), que es otra lectura con otro propósito.
     *
     * `marcaId` sólo aplica a modelos y filtra la lista a esa marca.
     */
    async listar(catalogo: ClaveDeCatalogo, marcaId?: number): Promise<ElementoDeCatalogo[]> {
        const sentencia = CATALOGOS[catalogo].exigeMarca
            ? `EXEC ${this.procedimiento(catalogo, 'Listar')} @0, @1`
            : `EXEC ${this.procedimiento(catalogo, 'Listar')} @0`;
        const parametros = CATALOGOS[catalogo].exigeMarca ? [marcaId ?? null, null] : [null];

        const filas: FilaElemento[] = await this.ejecutar(sentencia, parametros);

        return filas.map((fila) => this.deFila(catalogo, fila));
    }

    /**
     * Alta. En modelos la marca es obligatoria (criterio 2); en los otros cuatro, mandarla es
     * un error del llamador y no algo que ignorar en silencio — si se ignorara, quien la manda
     * creería que se guardó.
     */
    async crear(catalogo: ClaveDeCatalogo, datos: CrearElementoDto): Promise<ElementoDeCatalogo> {
        this.exigirMarcaCoherente(catalogo, datos.marcaId);

        const sentencia = CATALOGOS[catalogo].exigeMarca
            ? `EXEC ${this.procedimiento(catalogo, 'Insertar')} @0, @1, @2`
            : `EXEC ${this.procedimiento(catalogo, 'Insertar')} @0, @1`;
        const parametros = CATALOGOS[catalogo].exigeMarca
            ? [datos.nombre.trim(), datos.marcaId, datos.activo ?? true]
            : [datos.nombre.trim(), datos.activo ?? true];

        const filas: FilaElemento[] = await this.ejecutar(sentencia, parametros);

        return this.deFila(catalogo, filas[0]);
    }

    /**
     * Edición. El nombre en `null` deja la columna como está.
     *
     * En modelos, mover a otra marca revalida la unicidad **en la marca de destino**: el mismo
     * nombre puede estar libre en Toyota y ocupado en Mazda, y el procedimiento lo comprueba
     * con el nombre que quede después del cambio.
     */
    async actualizar(catalogo: ClaveDeCatalogo, id: number, cambios: ActualizarElementoDto): Promise<ElementoDeCatalogo> {
        this.exigirMarcaCoherente(catalogo, cambios.marcaId, true);

        const sentencia = CATALOGOS[catalogo].exigeMarca
            ? `EXEC ${this.procedimiento(catalogo, 'Actualizar')} @0, @1, @2`
            : `EXEC ${this.procedimiento(catalogo, 'Actualizar')} @0, @1`;
        const parametros = CATALOGOS[catalogo].exigeMarca
            ? [id, cambios.nombre?.trim() ?? null, cambios.marcaId ?? null]
            : [id, cambios.nombre?.trim() ?? null];

        const filas: FilaElemento[] = await this.ejecutar(sentencia, parametros);

        return this.deFila(catalogo, filas[0]);
    }

    /**
     * Activar o desactivar (criterio 5). Su propio endpoint y su propio procedimiento: el
     * `PATCH` general no acepta `activo`, como en todos los módulos desde el #36.
     */
    async cambiarEstado(catalogo: ClaveDeCatalogo, id: number, activo: boolean): Promise<ElementoDeCatalogo> {
        const filas: FilaElemento[] = await this.ejecutar(`EXEC ${this.procedimiento(catalogo, 'CambiarEstado')} @0, @1`, [id, activo]);

        return this.deFila(catalogo, filas[0]);
    }

    /**
     * Borrado (criterio 4). El procedimiento cuenta en las llaves foráneas **medidas** de ese
     * catálogo y rechaza con el literal del criterio más el detalle. La alternativa
     * —desactivarlo— la ofrece la pantalla en el mismo diálogo.
     */
    async eliminar(catalogo: ClaveDeCatalogo, id: number): Promise<void> {
        await this.ejecutar(`EXEC ${this.procedimiento(catalogo, 'Eliminar')} @0`, [id]);
    }

    /**
     * `marcaId` va con modelos y sólo con modelos.
     *
     * En la edición es opcional —se puede cambiar sólo el nombre—, pero en el alta de un
     * modelo es obligatorio: el criterio 2 lo pide y la columna es `NOT NULL`.
     */
    private exigirMarcaCoherente(catalogo: ClaveDeCatalogo, marcaId: number | undefined, esEdicion = false): void {
        const { exigeMarca, etiqueta } = CATALOGOS[catalogo];

        if (!exigeMarca && marcaId !== undefined) {
            throw new BadRequestException(`${etiqueta} no pertenece a una marca: no envíe marcaId.`);
        }

        if (exigeMarca && !esEdicion && marcaId === undefined) {
            throw new BadRequestException('Debe seleccionar la marca del modelo.');
        }
    }

    /** Traduce los `THROW` de los procedimientos al error HTTP que corresponde. */
    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            if (numero === 50501) {
                throw new BadRequestException(MENSAJE_NOMBRE_REQUERIDO);
            }

            if (numero === 50502) {
                throw new ConflictException(MENSAJE_NOMBRE_REPETIDO);
            }

            if (numero === 50503) {
                throw new NotFoundException(MENSAJE_REGISTRO_INEXISTENTE);
            }

            /*
             * Criterio 4: el mensaje del SP ya trae **qué** hay asociado —lo contó para
             * decidir el rechazo—, así que se pasa tal cual, igual que en el #41 y el #45.
             */
            if (numero === 50504) {
                throw new BadRequestException(message ?? MENSAJE_REGISTRO_EN_USO);
            }

            if (numero === 50505) {
                throw new BadRequestException(message ?? MENSAJE_MARCA_INVALIDA);
            }

            throw error;
        }
    }
}
