import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgregarCompatibilidadDto } from './dto/compatibilidad.dto';
import { CrearProductoDto } from './dto/crear-producto.dto';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_COMPATIBILIDAD_AGREGADA,
    ACCION_COMPATIBILIDAD_ELIMINADA,
    ACCION_PRODUCTO_CREADO,
    ACCION_PRODUCTO_ACTUALIZADO,
    ACCION_PRODUCTO_ESTADO_CAMBIADO,
    ACCION_PRODUCTO_ELIMINADO,
    MENSAJE_ANIOS_INVERTIDOS,
    MENSAJE_ANIO_FUERA_DE_RANGO,
    MENSAJE_CAMPOS_OBLIGATORIOS_PRODUCTO,
    MENSAJE_CODIGO_DUPLICADO,
    MENSAJE_COMPATIBILIDAD_DUPLICADA,
    MENSAJE_COMPATIBILIDAD_INEXISTENTE,
    MENSAJE_MODELO_DE_OTRA_MARCA,
    MENSAJE_NOMBRE_DUPLICADO,
    MENSAJE_PRODUCTO_EN_USO,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MENSAJE_PRODUCTO_NO_EXISTE,
    MODULO_BITACORA
} from './mensajes';

/** Un producto del catálogo (#83, #82). */
export interface ProductoRespuesta {
    id: number;
    codigoInterno: string;
    codigoBarras: string;
    nombre: string;
    descripcion: string | null;
    marcaProductoId: number;
    categoriaProductoId: number;
    tipoProductoId: number;
    unidadMedidaId: number;
    impuestoId: number;
    precioVenta: number | null;
    existenciaMinima: number | null;
    existenciaMaxima: number | null;
    bodegaId: number | null;
    ubicacionBodega: string;
    marca: string | null;
    categoria: string | null;
    existencia: number | null;
    compatibilidades: number;
    esCompatible: boolean | null;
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
    CodigoBarras: string;
    Nombre: string;
    Descripcion: string | null;
    MarcaProductoID: number;
    CategoriaProductoID: number;
    TipoProductoID: number;
    UnidadMedidaID: number;
    ImpuestoID: number;
    PrecioVenta: number | string | null;
    ExistenciaMinima: number | string | null;
    ExistenciaMaxima: number | string | null;
    BodegaID: number | null;
    UbicacionBodega: string;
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

const numero = (valor: number | string | null | undefined): number | null =>
    (valor === null || valor === undefined ? null : Number(valor));

/**
 * Productos y su compatibilidad con vehículos (#83, #82).
 *
 * El #83 estrenó la lectura del catálogo y las operaciones de compatibilidad.
 * El #82 agrega el alta, edición, cambio de estado y eliminación del producto.
 * Todo pasa por `sql/procedimientos/productos.sql`; no hay entidad.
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
            codigoBarras: fila.CodigoBarras,
            nombre: fila.Nombre,
            descripcion: fila.Descripcion ?? null,
            marcaProductoId: fila.MarcaProductoID,
            categoriaProductoId: fila.CategoriaProductoID,
            tipoProductoId: fila.TipoProductoID,
            unidadMedidaId: fila.UnidadMedidaID,
            impuestoId: fila.ImpuestoID,
            precioVenta: numero(fila.PrecioVenta),
            existenciaMinima: numero(fila.ExistenciaMinima),
            existenciaMaxima: numero(fila.ExistenciaMaxima),
            bodegaId: fila.BodegaID ?? null,
            ubicacionBodega: fila.UbicacionBodega,
            marca: fila.Marca ?? null,
            categoria: fila.Categoria ?? null,
            existencia: numero(fila.Existencia),
            compatibilidades: Number(fila.Compatibilidades ?? 0),
            esCompatible: fila.EsCompatible === null || fila.EsCompatible === undefined ? null : Boolean(fila.EsCompatible),
            precioCompraProveedor:
                fila.PrecioCompraProveedor === null || fila.PrecioCompraProveedor === undefined
                    ? null
                    : Number(fila.PrecioCompraProveedor),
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

    /* ============================================================
       LECTURA — heredado del #83
       ============================================================ */

    async listar(vehiculoId?: number, soloCompatibles = false, proveedorId?: number): Promise<ProductoRespuesta[]> {
        const filas: FilaProducto[] = await this.ejecutar('EXEC sp_Productos_Listar @0, @1, @2, @3', [
            null,
            vehiculoId ?? null,
            soloCompatibles ? 1 : 0,
            proveedorId ?? null
        ]);
        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<ProductoRespuesta> {
        const filas: FilaProducto[] = await this.ejecutar('EXEC sp_Productos_Listar @0, @1, @2, @3', [id, null, 0, null]);
        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_PRODUCTO_INEXISTENTE);
        }
        return this.deFila(filas[0]);
    }

    async listarCompatibilidades(productoId: number): Promise<CompatibilidadRespuesta[]> {
        const filas: FilaCompatibilidad[] = await this.ejecutar('EXEC sp_ProductosXVehiculosCompatibles_ListarPorProducto @0', [productoId]);
        return filas.map((fila) => this.deFilaCompatibilidad(fila));
    }

    /* ============================================================
       ESCRITURA — #82: alta, edición, estado, eliminación
       ============================================================ */

    async crear(datos: CrearProductoDto, usuarioId: number, direccionIp: string | null): Promise<ProductoRespuesta> {
        const filas: FilaProducto[] = await this.ejecutar(
            'EXEC sp_Productos_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16',
            [
                datos.codigoInterno.trim(),
                datos.codigoBarras.trim(),
                datos.nombre.trim(),
                datos.descripcion?.trim() ?? null,
                datos.marcaProductoId,
                datos.categoriaProductoId,
                datos.tipoProductoId,
                datos.unidadMedidaId,
                datos.precioVenta,
                datos.impuestoId,
                datos.existenciaMinima ?? 0,
                datos.existenciaMaxima ?? null,
                datos.bodegaId,
                datos.ubicacionBodega.trim(),
                datos.estado ?? true,
                datos.proveedorId ?? null,
                datos.precioCompra ?? null
            ]
        );

        const creado = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_PRODUCTO_CREADO,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Productos',
            registroAfectadoId: creado.id,
            valoresNuevos: JSON.stringify({
                codigoInterno: datos.codigoInterno,
                nombre: datos.nombre,
                precioVenta: datos.precioVenta,
                proveedorId: datos.proveedorId ?? null,
                precioCompra: datos.precioCompra ?? null
            }),
            descripcion: `Producto "${datos.nombre}" (${datos.codigoInterno}) creado.`
        });

        return creado;
    }

    async actualizar(
        id: number,
        datos: ActualizarProductoDto,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<ProductoRespuesta> {
        const filas: FilaProducto[] = await this.ejecutar(
            'EXEC sp_Productos_Actualizar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16, @17',
            [
                id,
                datos.codigoInterno.trim(),
                datos.codigoBarras.trim(),
                datos.nombre.trim(),
                datos.descripcion?.trim() ?? null,
                datos.marcaProductoId,
                datos.categoriaProductoId,
                datos.tipoProductoId,
                datos.unidadMedidaId,
                datos.precioVenta,
                datos.impuestoId,
                datos.existenciaMinima ?? 0,
                datos.existenciaMaxima ?? null,
                datos.bodegaId,
                datos.ubicacionBodega.trim(),
                datos.estado,
                datos.proveedorId ?? null,
                datos.precioCompra ?? null
            ]
        );

        const actualizado = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_PRODUCTO_ACTUALIZADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Productos',
            registroAfectadoId: id,
            valoresNuevos: JSON.stringify({
                codigoInterno: datos.codigoInterno,
                nombre: datos.nombre,
                precioVenta: datos.precioVenta,
                proveedorId: datos.proveedorId ?? null,
                precioCompra: datos.precioCompra ?? null
            }),
            descripcion: `Producto ${id} actualizado.`
        });

        return actualizado;
    }

    async cambiarEstado(
        id: number,
        estado: boolean,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<ProductoRespuesta> {
        const filas: FilaProducto[] = await this.ejecutar('EXEC sp_Productos_CambiarEstado @0, @1', [id, estado]);

        const actualizado = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_PRODUCTO_ESTADO_CAMBIADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Productos',
            registroAfectadoId: id,
            valoresNuevos: JSON.stringify({ estado }),
            descripcion: `Producto ${id} ${estado ? 'activado' : 'desactivado'}.`
        });

        return actualizado;
    }

    async eliminar(id: number, usuarioId: number, direccionIp: string | null): Promise<void> {
        await this.ejecutar('EXEC sp_Productos_Eliminar @0', [id]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_PRODUCTO_ELIMINADO,
            tipoOperacion: 'DELETE',
            tablaAfectada: 'Productos',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ productoId: id }),
            descripcion: `Producto ${id} eliminado.`
        });
    }

    /* ============================================================
       COMPATIBILIDAD — heredado del #83
       ============================================================ */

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

    /* ============================================================
       INFRAESTRUCTURA
       ============================================================ */

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` de los rangos `514xx` (#83) y `516xx` (#82). */
    protected traducir(error: unknown): unknown {
        const { number: numeroDeError } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /* ─── 514xx: compatibilidad (#83) ─── */
        if (numeroDeError === 51401) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        if (numeroDeError === 51402) {
            return new BadRequestException(message ?? MENSAJE_MODELO_DE_OTRA_MARCA);
        }

        if (numeroDeError === 51403) {
            return new BadRequestException(message ?? MENSAJE_ANIOS_INVERTIDOS);
        }

        if (numeroDeError === 51404) {
            return new BadRequestException(message ?? MENSAJE_ANIO_FUERA_DE_RANGO);
        }

        if (numeroDeError === 51405) {
            return new ConflictException(message ?? MENSAJE_COMPATIBILIDAD_DUPLICADA);
        }

        if (numeroDeError === 51406) {
            return new NotFoundException(message ?? MENSAJE_COMPATIBILIDAD_INEXISTENTE);
        }

        /* ─── 516xx: catálogo de productos (#82) ─── */
        if (numeroDeError === 51601) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS_PRODUCTO);
        }

        if (numeroDeError === 51602 || numeroDeError === 51603) {
            return new BadRequestException(message ?? MENSAJE_CODIGO_DUPLICADO);
        }

        if (numeroDeError === 51604) {
            return new BadRequestException(message ?? MENSAJE_NOMBRE_DUPLICADO);
        }

        if (numeroDeError === 51605 || numeroDeError === 51606 || numeroDeError === 51607 ||
            numeroDeError === 51608 || numeroDeError === 51609 || numeroDeError === 51610 ||
            numeroDeError === 51611 || numeroDeError === 51612 || numeroDeError === 51613 ||
            numeroDeError === 51614 || numeroDeError === 51615 || numeroDeError === 51619) {
            return new BadRequestException(message);
        }

        if (numeroDeError === 51616 || numeroDeError === 51617) {
            return new ConflictException(message ?? MENSAJE_CODIGO_DUPLICADO);
        }

        if (numeroDeError === 51618) {
            return new ConflictException(message ?? MENSAJE_NOMBRE_DUPLICADO);
        }

        if (numeroDeError === 51620) {
            return new BadRequestException(message);
        }

        if (numeroDeError === 51621 || numeroDeError === 51622 || numeroDeError === 51623) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_NO_EXISTE);
        }

        if (numeroDeError === 51624) {
            return new ConflictException(message ?? MENSAJE_PRODUCTO_EN_USO);
        }

        return error;
    }
}
