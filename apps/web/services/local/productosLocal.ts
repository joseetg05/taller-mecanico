import { CambiosDeProducto, CompatibilidadDeProducto, CompatibilidadNueva, Producto, ProductoNuevo } from '@/types';
import { ErrorDeNegocio, ProductosService } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { CATALOGOS_DE_VEHICULOS } from '../../data/vehiculos';
import {
    ANIO_MINIMO_COMPATIBILIDAD,
    MENSAJE_ANIOS_INVERTIDOS,
    MENSAJE_ANIO_FUERA_DE_RANGO,
    MENSAJE_COMPATIBILIDAD_DUPLICADA,
    MENSAJE_COMPATIBILIDAD_INEXISTENTE,
    MENSAJE_MODELO_DE_OTRA_MARCA,
    MENSAJE_PRODUCTO_INEXISTENTE,
    anioMaximoCompatibilidad
} from '../../data/productos';

/**
 * Catálogo de productos y compatibilidades en memoria (#83).
 *
 * Arranca con la misma semilla de repuestos que ya usaban el diagnóstico y la orden, así que el mock no
 * inventa un catálogo paralelo.
 *
 * **Más pobre que la API en dos cosas, y anotado**:
 *
 *   - no hay bitácora;
 *   - **el filtro del criterio 4 no puede resolver el vehículo**: el mock de productos no ve el almacén
 *     de vehículos con su marca, modelo y año, así que `listar` ignora `vehiculoId` y devuelve
 *     `esCompatible: null`. No es más permisivo —`null` significa «no se preguntó»— pero el filtro sólo
 *     se puede probar contra la base.
 */
let compatibilidades: CompatibilidadDeProducto[] = [];

/**
 * Los productos que llega el #82 a crear/editar en el mock, aparte de la semilla de repuestos.
 *
 * **Sin `localStorage`**: el resto de este mock tampoco lo usa —vive todo en memoria— así que un alta
 * o una edición sólo dura mientras la pestaña esté abierta. Es la misma limitación que ya tenía el
 * mock de compatibilidades.
 */
let creados: Producto[] = [];

/** Ediciones y cambios de estado sobre productos de la semilla o creados en esta sesión. */
let cambiosPorId: Record<number, Partial<Producto>> = {};

/** Productos de la semilla eliminados en esta sesión: `productosBase` los sigue generando siempre. */
let eliminados: Set<number> = new Set();

const productosBase = (): Producto[] =>
    CATALOGOS_DE_DIAGNOSTICOS.repuestos.map((item) => ({
        id: item.id,
        codigoInterno: item.codigoInterno,
        nombre: item.nombre,
        descripcion: null,
        precioVenta: item.precioVenta,
        existenciaMinima: null,
        existenciaMaxima: null,
        bodegaId: null,
        marca: null,
        categoria: null,
        existencia: item.existenciaDisponible,
        compatibilidades: compatibilidades.filter((compatible) => compatible.productoId === item.id).length,
        /* `null` = no se preguntó por ningún vehículo. Ver el comentario del módulo. */
        esCompatible: null,
        activo: true
    }));

const productos = (): Producto[] =>
    [...productosBase(), ...creados]
        .filter((producto) => !eliminados.has(producto.id))
        .map((producto) => ({
            ...producto,
            ...cambiosPorId[producto.id]
        }));

let siguienteId = 1000;

export const productosLocal: ProductosService = {
    async listar() {
        return demora(productos());
    },

    async obtener(id) {
        return demora(productos().find((producto) => producto.id === id) ?? null);
    },

    /* #82: alta, edición, estado y eliminación, todo en memoria. */
    async crear(datos: ProductoNuevo) {
        if (productos().some((producto) => producto.codigoInterno.toLowerCase() === datos.codigoInterno.trim().toLowerCase())) {
            throw new ErrorDeNegocio('Ya existe un producto con ese código interno.');
        }

        const nuevo: Producto = {
            id: siguienteId++,
            codigoInterno: datos.codigoInterno.trim(),
            codigoBarras: datos.codigoBarras.trim(),
            nombre: datos.nombre.trim(),
            descripcion: datos.descripcion?.trim() ?? null,
            precioVenta: datos.precioVenta,
            existenciaMinima: datos.existenciaMinima ?? 0,
            existenciaMaxima: datos.existenciaMaxima ?? null,
            bodegaId: datos.bodegaId,
            ubicacionBodega: datos.ubicacionBodega.trim(),
            marca: null,
            categoria: null,
            marcaProductoId: datos.marcaProductoId,
            categoriaProductoId: datos.categoriaProductoId,
            tipoProductoId: datos.tipoProductoId,
            unidadMedidaId: datos.unidadMedidaId,
            impuestoId: datos.impuestoId,
            proveedorId: datos.proveedorId ?? null,
            precioCompra: datos.precioCompra ?? null,
            existencia: 0,
            compatibilidades: 0,
            esCompatible: null,
            activo: datos.estado ?? true
        };

        creados = [...creados, nuevo];
        return demora(nuevo);
    },

    async actualizar(id: number, cambios: CambiosDeProducto) {
        const existente = productos().find((producto) => producto.id === id);

        if (!existente) {
            throw new ErrorDeNegocio('El producto indicado no existe.');
        }

        if (
            productos().some(
                (producto) => producto.id !== id && producto.codigoInterno.toLowerCase() === cambios.codigoInterno.trim().toLowerCase()
            )
        ) {
            throw new ErrorDeNegocio('Ya existe un producto con ese código interno.');
        }

        const actualizado: Partial<Producto> = {
            codigoInterno: cambios.codigoInterno.trim(),
            codigoBarras: cambios.codigoBarras.trim(),
            nombre: cambios.nombre.trim(),
            descripcion: cambios.descripcion?.trim() ?? null,
            precioVenta: cambios.precioVenta,
            existenciaMinima: cambios.existenciaMinima ?? 0,
            existenciaMaxima: cambios.existenciaMaxima ?? null,
            bodegaId: cambios.bodegaId,
            ubicacionBodega: cambios.ubicacionBodega.trim(),
            marcaProductoId: cambios.marcaProductoId,
            categoriaProductoId: cambios.categoriaProductoId,
            tipoProductoId: cambios.tipoProductoId,
            unidadMedidaId: cambios.unidadMedidaId,
            impuestoId: cambios.impuestoId,
            proveedorId: cambios.proveedorId ?? null,
            precioCompra: cambios.precioCompra ?? null,
            activo: cambios.estado
        };

        cambiosPorId = { ...cambiosPorId, [id]: { ...cambiosPorId[id], ...actualizado } };
        return demora({ ...existente, ...actualizado } as Producto);
    },

    async cambiarEstado(id: number, activo: boolean) {
        const existente = productos().find((producto) => producto.id === id);

        if (!existente) {
            throw new ErrorDeNegocio('El producto indicado no existe.');
        }

        cambiosPorId = { ...cambiosPorId, [id]: { ...cambiosPorId[id], activo } };
        return demora({ ...existente, activo });
    },

    async eliminar(id: number) {
        const existente = productos().find((producto) => producto.id === id);

        if (!existente) {
            throw new ErrorDeNegocio('El producto indicado no existe.');
        }

        creados = creados.filter((producto) => producto.id !== id);
        eliminados.add(id);
        const { [id]: _omitido, ...resto } = cambiosPorId;
        cambiosPorId = resto;

        return demora(undefined);
    },

    async listarCompatibilidades(productoId: number) {
        return demora(compatibilidades.filter((item) => item.productoId === productoId));
    },

    /**
     * Criterios 1, 2 y 3. **Las mismas reglas que el procedimiento**:
     *
     *   - el modelo tiene que pertenecer a la marca (§2.b);
     *   - los años se comparan **sólo si vienen los dos** (§2.c);
     *   - un segundo rango del mismo modelo se rechaza, porque la `PK` no incluye los años (§2.a).
     */
    async agregarCompatibilidad(productoId: number, datos: CompatibilidadNueva) {
        if (!productos().some((producto) => producto.id === productoId)) {
            throw new ErrorDeNegocio(MENSAJE_PRODUCTO_INEXISTENTE);
        }

        const modelo = CATALOGOS_DE_VEHICULOS.modelos.find((item) => item.id === datos.modeloVehiculoId);

        if (!modelo || modelo.marcaId !== datos.marcaVehiculoId) {
            throw new ErrorDeNegocio(MENSAJE_MODELO_DE_OTRA_MARCA);
        }

        if (datos.anioDesde !== undefined && datos.anioHasta !== undefined && datos.anioDesde > datos.anioHasta) {
            throw new ErrorDeNegocio(MENSAJE_ANIOS_INVERTIDOS);
        }

        const fueraDeRango = (anio?: number) => anio !== undefined && (anio < ANIO_MINIMO_COMPATIBILIDAD || anio > anioMaximoCompatibilidad());

        if (fueraDeRango(datos.anioDesde) || fueraDeRango(datos.anioHasta)) {
            throw new ErrorDeNegocio(MENSAJE_ANIO_FUERA_DE_RANGO);
        }

        if (compatibilidades.some((item) => item.productoId === productoId && item.modeloVehiculoId === datos.modeloVehiculoId)) {
            throw new ErrorDeNegocio(MENSAJE_COMPATIBILIDAD_DUPLICADA);
        }

        const marca = CATALOGOS_DE_VEHICULOS.marcas.find((item) => item.id === datos.marcaVehiculoId);

        compatibilidades = [
            ...compatibilidades,
            {
                productoId,
                marcaVehiculoId: datos.marcaVehiculoId,
                marca: marca?.nombre ?? '',
                modeloVehiculoId: datos.modeloVehiculoId,
                modelo: modelo.nombre,
                anioDesde: datos.anioDesde ?? null,
                anioHasta: datos.anioHasta ?? null
            }
        ];

        return demora(compatibilidades.filter((item) => item.productoId === productoId));
    },

    /** Criterio 5. **Las tres claves**, como el procedimiento: la tabla no tiene id propio. */
    async eliminarCompatibilidad(productoId: number, marcaVehiculoId: number, modeloVehiculoId: number) {
        const existe = compatibilidades.some(
            (item) => item.productoId === productoId && item.marcaVehiculoId === marcaVehiculoId && item.modeloVehiculoId === modeloVehiculoId
        );

        if (!existe) {
            throw new ErrorDeNegocio(MENSAJE_COMPATIBILIDAD_INEXISTENTE);
        }

        compatibilidades = compatibilidades.filter(
            (item) => !(item.productoId === productoId && item.marcaVehiculoId === marcaVehiculoId && item.modeloVehiculoId === modeloVehiculoId)
        );

        return demora(compatibilidades.filter((item) => item.productoId === productoId));
    }
};
