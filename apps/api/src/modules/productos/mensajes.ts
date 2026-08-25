/** Literales y códigos del módulo de productos (#83, #82). Rango `514xx` y `516xx`. */

/* ─── 514xx: compatibilidad con vehículos (#83) ─── */

export const MENSAJE_PRODUCTO_INEXISTENTE = 'El producto indicado no existe.';

/** Criterio 2 del #83: la validación que las dos `FK` **no** hacen (§2.b). */
export const MENSAJE_MODELO_DE_OTRA_MARCA = 'El modelo seleccionado no pertenece a la marca indicada.';

/** Criterio 3 del #83, literal exacto. */
export const MENSAJE_ANIOS_INVERTIDOS = 'El año inicial no puede ser mayor al año final.';

/** Mensaje propio y no el del criterio 3: un año fuera de rango es otro problema. */
export const MENSAJE_ANIO_FUERA_DE_RANGO = 'El año debe estar entre 1950 y el año próximo.';

/**
 * §2.a del #83 — **la `PK` no incluye los años.**
 *
 * `ProductosXVehiculosCompatibles` tiene clave `(ProductoID, MarcaVehiculoID, ModeloVehiculoID)`, así que
 * un producto tiene **un solo rango por modelo**. Una pieza que sirve para el Corolla 2005–2010 y otra
 * vez para el 2015–2020 **no es representable**.
 *
 * El duplicado se detecta antes del `INSERT` para responder qué hacer en vez de dejar salir el error de
 * llave como un 500. **Petición de esquema**: mover los años a la clave, o darle a la tabla un `ID`
 * propio.
 */
export const MENSAJE_COMPATIBILIDAD_DUPLICADA = 'Ese modelo ya tiene una compatibilidad registrada para este producto; modifíquela en lugar de agregar otra.';

export const MENSAJE_COMPATIBILIDAD_INEXISTENTE = 'La compatibilidad indicada no existe.';

/* ─── 516xx: catálogo de productos (#82) ─── */

/** Criterio 2 del #82: campos obligatorios vacíos. */
export const MENSAJE_CAMPOS_OBLIGATORIOS_PRODUCTO = 'Debe completar los campos obligatorios.';

/** Criterio 3 del #82: código interno o código de barras duplicado. */
export const MENSAJE_CODIGO_DUPLICADO = 'Ya existe un producto con ese código.';

/** Nombre de producto duplicado. */
export const MENSAJE_NOMBRE_DUPLICADO = 'Ya existe un producto con ese nombre.';

/** Producto no encontrado (51621, 51622, 51623). */
export const MENSAJE_PRODUCTO_NO_EXISTE = 'El producto no existe.';

/** Producto con registros históricos (51624). */
export const MENSAJE_PRODUCTO_EN_USO = 'No se puede eliminar: el producto está asociado a información histórica.';

/* ─── Bitácora ─── */

export const MODULO_BITACORA = 'productos';
export const ACCION_COMPATIBILIDAD_AGREGADA = 'Compatibilidad de repuesto agregada';
export const ACCION_COMPATIBILIDAD_ELIMINADA = 'Compatibilidad de repuesto eliminada';
export const ACCION_PRODUCTO_CREADO = 'Producto creado';
export const ACCION_PRODUCTO_ACTUALIZADO = 'Producto actualizado';
export const ACCION_PRODUCTO_ESTADO_CAMBIADO = 'Estado de producto cambiado';
export const ACCION_PRODUCTO_ELIMINADO = 'Producto eliminado';
