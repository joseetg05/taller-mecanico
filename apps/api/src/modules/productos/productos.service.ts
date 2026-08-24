import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgregarCompatibilidadDto } from './dto/compatibilidad.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_COMPATIBILIDAD_AGREGADA,
    ACCION_COMPATIBILIDAD_ELIMINADA,
    MENSAJE_ANIOS_INVERTIDOS,
    MENSAJE_ANIO_FUERA_DE_RANGO,
    MENSAJE_COMPATIBILIDAD_DUPLICADA,
    MENSAJE_COMPATIBILIDAD_INEXISTENTE,
    MENSAJE_MODELO_DE_OTRA_MARCA,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MODULO_BITACORA
} from './mensajes';

/** Un producto del catálogo (#83). */
export interface ProductoRespuesta {
    id: number;
    codigoInterno: string;
    nombre: string;
    descripcion: string | null;
    precioVenta: number | null;
    existenciaMinima: number | null;
    existenciaMaxima: number | null;
    bodegaId: number | null;
    marca: string | null;
    categoria: string | null;
    /** Sumada entre bodegas, con el criterio del #55 y del #68. */
    existencia: number | null;
    compatibilidades: number;
    /**
     * Criterio 4 del #83. **`null` no es `false`**: `null` significa «no se preguntó por ningún
     * vehículo», y `false`, «este producto no sirve para ese vehículo».
     *
     * Y un producto con `false` y **cero compatibilidades registradas** no es incompatible: es un
     * producto sin datos. La pantalla advierte, no bloquea.
     */
    esCompatible: boolean | null;
    /**
     * #95, criterio 4 — el costo de referencia **del proveedor consultado**.
     *
     * `null` cuando no se preguntó por proveedor, o cuando ese proveedor no suministra el producto.
     */
    precioCompraProveedor: number | null;
    activo: boolean;
}

/** Una compatibilidad registrada (#83). **Sin id propio**: la clave son las tres columnas (§2.a). */
export interface CompatibilidadRespuesta {
    productoId: number;
    marcaVehiculoId: number;
    marca: string;
    modeloVehiculoId: number;
    modelo: string;
    anioDesde: number | null;
    anioHasta: number | null;
}

interface FilaProducto {
    ProductoID: number;
    CodigoInterno: string;
    Nombre: string;
    Descripcion: string | null;
    PrecioVenta: number | string | null;
    ExistenciaMinima: number | string | null;
    ExistenciaMaxima: number | string | null;
    BodegaID: number | null;
    Marca: string | null;
    Categoria: string | null;
    Existencia: number | string | null;
    Compatibilidades: number;
    EsCompatible: boolean | null;
    PrecioCompraProveedor: number | string | null;
    Estado: boolean;
}

interface FilaCompatibilidad {
    ProductoID: number;
    MarcaVehiculoID: number;
    Marca: string;
    ModeloVehiculoID: number;
    Modelo: string;
    AnioDesde: number | null;
    AnioHasta: number | null;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

/**
 * Productos y su compatibilidad con vehículos (#83).
 *
 * Sólo lo que la compatibilidad necesita: la lectura del catálogo —con el filtro del criterio 4— y las
 * tres operaciones de compatibilidad. **El alta y la edición del producto son el #82**, que extiende
 * este módulo.
 */
@Injectable()
export class ProductosService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    private deFila(fila: FilaProducto): ProductoRespuesta {
        return {
            id: fila.ProductoID,
            codigoInterno: fila.CodigoInterno,
            nombre: fila.Nombre,
            descripcion: fila.Descripcion ?? null,
            precioVenta: numero(fila.PrecioVenta),
            existenciaMinima: numero(fila.ExistenciaMinima),
            existenciaMaxima: numero(fila.ExistenciaMaxima),
            bodegaId: fila.BodegaID ?? null,
            marca: fila.Marca ?? null,
            categoria: fila.Categoria ?? null,
            existencia: numero(fila.Existencia),
            compatibilidades: Number(fila.Compatibilidades ?? 0),
            esCompatible: fila.EsCompatible === null || fila.EsCompatible === undefined ? null : Boolean(fila.EsCompatible),
            precioCompraProveedor:
                fila.PrecioCompraProveedor === null || fila.PrecioCompraProveedor === undefined ? null : Number(fila.PrecioCompraProveedor),
            activo: Boolean(fila.Estado)
        };
    }

    private deFilaCompatibilidad(fila: FilaCompatibilidad): CompatibilidadRespuesta {
        return {
            productoId: fila.ProductoID,
            marcaVehiculoId: fila.MarcaVehiculoID,
            marca: fila.Marca,
            modeloVehiculoId: fila.ModeloVehiculoID,
            modelo: fila.Modelo,
            anioDesde: fila.AnioDesde ?? null,
            anioHasta: fila.AnioHasta ?? null
        };
    }

    /**
     * El catálogo, con el filtro del criterio 4 (#83, §2.d).
     *
     * **`soloCompatibles` es opcional y apagado por omisión**, y eso es lo importante: hoy la tabla de
     * compatibilidades está **vacía**, así que filtrar siempre no devolvería ningún producto y la
     * búsqueda de repuestos de la orden (#68) parecería rota.
     */
    async listar(vehiculoId?: number, soloCompatibles = false, proveedorId?: number): Promise<ProductoRespuesta[]> {
        const filas: FilaProducto[] = await this.ejecutar('EXEC sp_Productos_Listar @0, @1, @2, @3', [
            null,
            vehiculoId ?? null,
            soloCompatibles ? 1 : 0,
            /* #95, criterio 4. `null` = no filtra: la asociación está vacía hasta que se cargue. */
            proveedorId ?? null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<ProductoRespuesta> {
        const filas: FilaProducto[] = await this.ejecutar('EXEC sp_Productos_Listar @0, @1, @2', [id, null, 0]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_PRODUCTO_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    async listarCompatibilidades(productoId: number): Promise<CompatibilidadRespuesta[]> {
        const filas: FilaCompatibilidad[] = await this.ejecutar('EXEC sp_ProductosXVehiculosCompatibles_ListarPorProducto @0', [productoId]);

        return filas.map((fila) => this.deFilaCompatibilidad(fila));
    }

    /** Criterios 1, 2 y 3 del #83. Devuelve la lista completa, para que la pestaña se refresque sola. */
    async agregarCompatibilidad(
        productoId: number,
        datos: AgregarCompatibilidadDto,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<CompatibilidadRespuesta[]> {
        const filas: FilaCompatibilidad[] = await this.ejecutar('EXEC sp_ProductosXVehiculosCompatibles_Insertar @0, @1, @2, @3, @4', [
            productoId,
            datos.marcaVehiculoId,
            datos.modeloVehiculoId,
            datos.anioDesde ?? null,
            datos.anioHasta ?? null
        ]);

        const compatibilidades = filas.map((fila) => this.deFilaCompatibilidad(fila));
        const agregada = compatibilidades.find((item) => item.modeloVehiculoId === datos.modeloVehiculoId);

        /* Best-effort: la compatibilidad tiene su fila, así que el dato no vive sólo en la bitácora. */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_COMPATIBILIDAD_AGREGADA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'ProductosXVehiculosCompatibles',
            registroAfectadoId: productoId,
            valoresNuevos: JSON.stringify({
                marca: agregada?.marca,
                modelo: agregada?.modelo,
                anioDesde: datos.anioDesde ?? null,
                anioHasta: datos.anioHasta ?? null
            }),
            descripcion: `Compatibilidad ${agregada?.marca ?? ''} ${agregada?.modelo ?? ''} agregada al producto ${productoId}.`
        });

        return compatibilidades;
    }

    /**
     * Criterios 5 y 6 del #83.
     *
     * **Recibe las tres claves y no un id**, porque la tabla no tiene columna de identificador propio
     * (§2.a). Es el único borrado del proyecto con esta forma.
     */
    async eliminarCompatibilidad(
        productoId: number,
        marcaVehiculoId: number,
        modeloVehiculoId: number,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<CompatibilidadRespuesta[]> {
        const filas: FilaCompatibilidad[] = await this.ejecutar('EXEC sp_ProductosXVehiculosCompatibles_Eliminar @0, @1, @2', [
            productoId,
            marcaVehiculoId,
            modeloVehiculoId
        ]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_COMPATIBILIDAD_ELIMINADA,
            tipoOperacion: 'DELETE',
            tablaAfectada: 'ProductosXVehiculosCompatibles',
            registroAfectadoId: productoId,
            valoresAnteriores: JSON.stringify({ marcaVehiculoId, modeloVehiculoId }),
            descripcion: `Compatibilidad del modelo ${modeloVehiculoId} eliminada del producto ${productoId}.`
        });

        return filas.map((fila) => this.deFilaCompatibilidad(fila));
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `514xx`. */
    protected traducir(error: unknown): unknown {
        const { number: numeroDeError } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numeroDeError === 51401) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        /* Criterios 2 y 3: **400**, el dato está mal y hay que corregirlo. */
        if (numeroDeError === 51402) {
            return new BadRequestException(message ?? MENSAJE_MODELO_DE_OTRA_MARCA);
        }

        if (numeroDeError === 51403) {
            return new BadRequestException(message ?? MENSAJE_ANIOS_INVERTIDOS);
        }

        if (numeroDeError === 51404) {
            return new BadRequestException(message ?? MENSAJE_ANIO_FUERA_DE_RANGO);
        }

        /*
         * §2.a: **409 y no 400.** El dato está bien formado; lo que no admite otra fila es la llave
         * primaria, y el mensaje dice qué hacer en su lugar.
         */
        if (numeroDeError === 51405) {
            return new ConflictException(message ?? MENSAJE_COMPATIBILIDAD_DUPLICADA);
        }

        if (numeroDeError === 51406) {
            return new NotFoundException(message ?? MENSAJE_COMPATIBILIDAD_INEXISTENTE);
        }

        return error;
    }
}
