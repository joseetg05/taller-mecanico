import { CompatibilidadDeProducto, CompatibilidadNueva, Producto } from '@/types';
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

const productos = (): Producto[] =>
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

export const productosLocal: ProductosService = {
    async listar() {
        return demora(productos());
    },

    async obtener(id) {
        return demora(productos().find((producto) => producto.id === id) ?? null);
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
