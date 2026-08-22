import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarBodegaDto, CambiarEstadoBodegaDto, CrearBodegaDto } from './dto/bodega.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_BODEGA_ALTA,
    ACCION_BODEGA_ESTADO,
    ACCION_BODEGA_MODIFICACION,
    MENSAJE_BODEGA_CON_EXISTENCIAS,
    MENSAJE_BODEGA_INEXISTENTE,
    MENSAJE_NOMBRE_REPETIDO,
    MENSAJE_NOMBRE_REQUERIDO,
    MODULO_BITACORA
} from './mensajes';

/**
 * Una bodega (#86).
 *
 * **Sin `descripcion`**: la columna no existe (§2.a). Y las tres cuentas no son decorativas — son las
 * que hacen que la pantalla pueda explicar sus propias reglas:
 *
 * - `productosConExistencia` es la del criterio 3, y cuenta **sólo los mayores que cero**;
 * - `tieneMovimientos` es la del criterio 4, y por eso el borrado **no se ofrece**;
 * - `productosPredeterminados` avisa de un efecto que el criterio no menciona: desactivar una bodega
 *   que es la predeterminada de algún producto deja al consumo del #70 sin bodega de salida.
 */
export interface BodegaRespuesta {
    id: number;
    nombre: string;
    ubicacion: string | null;
    activo: boolean;
    productosConExistencia: number;
    unidadesEnExistencia: number;
    tieneMovimientos: boolean;
    productosPredeterminados: number;
}

interface FilaBodega {
    BodegaID: number;
    Nombre: string;
    Ubicacion: string | null;
    Estado: boolean;
    ProductosConExistencia: number;
    UnidadesEnExistencia: number | string;
    TieneMovimientos: boolean;
    ProductosPredeterminados: number;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Inventario — bodegas (#86).
 *
 * Todo pasa por `sql/procedimientos/inventario.sql` (criterio 6). **`ExistenciasProductos` es la verdad
 * sobre dónde está un producto**; `Productos.BodegaID` es sólo la bodega por omisión. La decisión está
 * escrita en el encabezado de ese archivo para que el #87 al #90 no la tomen de otra forma.
 */
@Injectable()
export class InventarioService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    protected deFila(fila: FilaBodega): BodegaRespuesta {
        return {
            id: fila.BodegaID,
            nombre: fila.Nombre,
            ubicacion: fila.Ubicacion ?? null,
            activo: Boolean(fila.Estado),
            productosConExistencia: Number(fila.ProductosConExistencia ?? 0),
            unidadesEnExistencia: Number(fila.UnidadesEnExistencia ?? 0),
            tieneMovimientos: Boolean(fila.TieneMovimientos),
            productosPredeterminados: Number(fila.ProductosPredeterminados ?? 0)
        };
    }

    async listarBodegas(): Promise<BodegaRespuesta[]> {
        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Listar @0', [null]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtenerBodega(id: number): Promise<BodegaRespuesta> {
        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_BODEGA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    async crearBodega(datos: CrearBodegaDto, usuarioId: number, direccionIp: string | null): Promise<BodegaRespuesta> {
        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Insertar @0, @1, @2', [
            datos.nombre.trim(),
            datos.ubicacion?.trim() || null,
            datos.activo === undefined ? 1 : datos.activo ? 1 : 0
        ]);

        const bodega = this.deFila(filas[0]);

        /* Best-effort: la bodega tiene su fila, así que el dato no vive sólo en la bitácora (§7.4). */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_BODEGA_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Bodegas',
            registroAfectadoId: bodega.id,
            valoresNuevos: JSON.stringify({ nombre: bodega.nombre, ubicacion: bodega.ubicacion, activo: bodega.activo }),
            descripcion: `Bodega ${bodega.nombre} creada.`
        });

        return bodega;
    }

    /** **Parcial**: lo que no viaja no se toca; `null` o `''` borran la ubicación (patrón del #45). */
    async actualizarBodega(id: number, cambios: ActualizarBodegaDto, usuarioId: number, direccionIp: string | null): Promise<BodegaRespuesta> {
        const anterior = await this.obtenerBodega(id);

        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Actualizar @0, @1, @2, @3', [
            id,
            cambios.nombre?.trim() || null,
            typeof cambios.ubicacion === 'string' && cambios.ubicacion.trim() !== '' ? cambios.ubicacion.trim() : null,
            cambios.ubicacion === null || cambios.ubicacion === '' ? 1 : 0
        ]);

        const bodega = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_BODEGA_MODIFICACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Bodegas',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ nombre: anterior.nombre, ubicacion: anterior.ubicacion }),
            valoresNuevos: JSON.stringify({ nombre: bodega.nombre, ubicacion: bodega.ubicacion }),
            descripcion: `Bodega ${bodega.nombre} modificada.`
        });

        return bodega;
    }

    /**
     * Criterio 3 del #86.
     *
     * La regla —no desactivar con existencias— vive en el procedimiento, no acá: un `curl` pasa por el
     * mismo camino. Y **el número de productos no va dentro del literal**: el criterio exige el texto
     * fijo *y* «indicar cuántos», así que el conteo viaja en la respuesta y la pantalla lo muestra
     * aparte. Es lo mismo que el #38 hizo con los vehículos del cliente.
     */
    async cambiarEstadoBodega(id: number, datos: CambiarEstadoBodegaDto, usuarioId: number, direccionIp: string | null): Promise<BodegaRespuesta> {
        const anterior = await this.obtenerBodega(id);

        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_CambiarEstado @0, @1', [id, datos.activo ? 1 : 0]);

        const bodega = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_BODEGA_ESTADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Bodegas',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ activo: anterior.activo }),
            valoresNuevos: JSON.stringify({ activo: bodega.activo }),
            descripcion: `Bodega ${bodega.nombre}: ${bodega.activo ? 'activada' : 'desactivada'}.`
        });

        return bodega;
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `515xx`. */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 51501) {
            return new BadRequestException(message ?? MENSAJE_NOMBRE_REQUERIDO);
        }

        /* **409**: el nombre puede estar bien escrito; lo que pasa es que ya existe (§4.3 de la guía). */
        if (numero === 51502) {
            return new ConflictException(message ?? MENSAJE_NOMBRE_REPETIDO);
        }

        if (numero === 51503) {
            return new NotFoundException(message ?? MENSAJE_BODEGA_INEXISTENTE);
        }

        /*
         * Criterio 3. **409**: el cuerpo está bien —`activo: false` es válido—; lo que no admite la
         * operación es el estado del inventario en esa bodega.
         */
        if (numero === 51504) {
            return new ConflictException(message ?? MENSAJE_BODEGA_CON_EXISTENCIAS);
        }

        return error;
    }
}
