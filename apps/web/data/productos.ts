/**
 * Reglas y literales del catálogo de productos y su compatibilidad (#83).
 *
 * Las mismas reglas que `sql/procedimientos/productos.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 3 del #83, literal exacto. */
export const MENSAJE_ANIOS_INVERTIDOS = 'El año inicial no puede ser mayor al año final.';

/** Mensaje propio: un año fuera de rango no es un problema de orden. */
export const MENSAJE_ANIO_FUERA_DE_RANGO = 'El año debe estar entre 1950 y el año próximo.';

/** Criterio 2 del #83: lo que las dos `FK` **no** validan (§2.b). */
export const MENSAJE_MODELO_DE_OTRA_MARCA = 'El modelo seleccionado no pertenece a la marca indicada.';

/**
 * §2.a del #83 — **la llave primaria no incluye los años.**
 *
 * `ProductosXVehiculosCompatibles` tiene clave `(ProductoID, MarcaVehiculoID, ModeloVehiculoID)`, así que
 * un producto tiene **un solo rango por modelo**: una pieza que sirve para el Corolla 2005–2010 y otra
 * vez para el 2015–2020 **no se puede expresar**.
 *
 * El mensaje dice qué hacer en su lugar. **Petición de esquema**: mover los años a la clave o darle a la
 * tabla un id propio.
 */
export const MENSAJE_COMPATIBILIDAD_DUPLICADA = 'Ese modelo ya tiene una compatibilidad registrada para este producto; modifíquela en lugar de agregar otra.';

export const MENSAJE_COMPATIBILIDAD_INEXISTENTE = 'La compatibilidad indicada no existe.';
export const MENSAJE_PRODUCTO_INEXISTENTE = 'El producto indicado no existe.';

export const MENSAJE_COMPATIBILIDAD_AGREGADA = 'Compatibilidad agregada correctamente.';
export const MENSAJE_COMPATIBILIDAD_ELIMINADA = 'Compatibilidad eliminada.';
export const MENSAJE_COMPATIBILIDAD_FALLIDA = 'No se pudo guardar la compatibilidad, intente nuevamente.';

/** Criterio 5 del #83, literal exacto. */
export const CONFIRMAR_ELIMINAR_COMPATIBILIDAD = '¿Desea eliminar esta compatibilidad?';

export const MENSAJE_SIN_PRODUCTOS = 'Todavía no hay productos en el catálogo.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron productos con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los productos, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer el catálogo de productos.';
export const SIN_COMPATIBILIDADES = 'Este producto no tiene compatibilidades registradas.';

/**
 * §2.d del #83 — **un producto sin compatibilidades no es incompatible.**
 *
 * Es un producto **sin datos**, y la diferencia importa: el criterio 4 dice «poder filtrar», no
 * «impedir». Por eso la pantalla advierte y nunca bloquea.
 */
export const AVISO_SIN_DATOS_DE_COMPATIBILIDAD = 'Sin compatibilidades registradas: no significa que no sirva, significa que no hay datos.';

/** El filtro del criterio 4 está **apagado por omisión**, y hay una razón concreta. */
export const AVISO_FILTRO_APAGADO = 'El catálogo de compatibilidades todavía se está cargando, así que el filtro viene apagado: al encenderlo puede quedar vacío.';

/** Cómo se lee un rango con nulos (§2.c). */
export function rangoDeAnios(desde: number | null, hasta: number | null): string {
    if (desde === null && hasta === null) {
        return 'Cualquier año';
    }

    if (desde !== null && hasta === null) {
        return `${desde} en adelante`;
    }

    if (desde === null && hasta !== null) {
        return `Hasta ${hasta}`;
    }

    return `${desde} – ${hasta}`;
}

export const ANIO_MINIMO_COMPATIBILIDAD = 1950;
export const anioMaximoCompatibilidad = (): number => new Date().getFullYear() + 1;

/* ============================================================
   #82 — Administrar productos y repuestos (alta, edición, estado y eliminación).
   ============================================================ */

export const TITULO_NUEVO_PRODUCTO = 'Nuevo producto';
export const TITULO_EDITAR_PRODUCTO = 'Editar producto';

export const MENSAJE_PRODUCTO_CREADO = 'Producto registrado correctamente.';
export const MENSAJE_PRODUCTO_ACTUALIZADO = 'Producto actualizado correctamente.';
export const MENSAJE_PRODUCTO_GUARDADO_FALLIDO = 'No se pudo guardar el producto, intente nuevamente.';
export const MENSAJE_PRODUCTO_ESTADO_CAMBIADO = 'Estado del producto actualizado.';
export const MENSAJE_PRODUCTO_ESTADO_FALLIDO = 'No se pudo cambiar el estado del producto.';
export const MENSAJE_PRODUCTO_ELIMINADO = 'Producto eliminado.';
export const MENSAJE_PRODUCTO_ELIMINAR_FALLIDO = 'No se pudo eliminar el producto.';

export const confirmarActivarProducto = (nombre: string): string => `¿Desea activar el producto "${nombre}"?`;
export const confirmarDesactivarProducto = (nombre: string): string => `¿Desea desactivar el producto "${nombre}"?`;
export const confirmarEliminarProducto = (nombre: string): string => `¿Desea eliminar el producto "${nombre}"? Esta acción no se puede deshacer.`;

/* ============================================================
   #85 — criterios 3 y 4: resalte de existencia mínima y filtros dedicados.
   ============================================================ */

/** Mismo criterio visual que la pantalla de bajo mínimo (`inventario/bajo-minimo`): fila en alerta. */
export const productoBajoMinimo = (producto: { existencia: number | null; existenciaMinima: number | null }): boolean =>
    producto.existenciaMinima !== null && (producto.existencia ?? 0) <= producto.existenciaMinima;
