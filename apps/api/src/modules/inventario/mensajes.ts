/** Literales y códigos del módulo de inventario (#86 al #90). Rango `515xx`. */

/** Criterio 2 del #86, literal exacto. **Propio del módulo**, no el genérico del proyecto. */
export const MENSAJE_NOMBRE_REQUERIDO = 'Debe ingresar el nombre de la bodega.';

/** Criterio 3 del #86, literal exacto. El número de productos va **aparte**, no dentro del texto. */
export const MENSAJE_BODEGA_CON_EXISTENCIAS = 'No se puede desactivar: la bodega tiene existencias.';

/**
 * Criterio 4 del #86, literal exacto.
 *
 * **El borrado no se implementa** —el criterio 6 no lista un `_Eliminar` y el proyecto no borra
 * catálogos, los desactiva—. Este literal existe para que la pantalla pueda explicar por qué una bodega
 * con movimientos no se toca, sin ofrecer un botón que no debería existir.
 */
export const MENSAJE_BODEGA_CON_MOVIMIENTOS = 'No se puede eliminar: la bodega tiene movimientos históricos.';

/** Criterio 5 del #86, literal exacto. */
export const MENSAJE_BODEGA_GUARDADA = 'Bodega guardada correctamente.';

export const MENSAJE_BODEGA_INEXISTENTE = 'La bodega indicada no existe.';
export const MENSAJE_NOMBRE_REPETIDO = 'Ya existe una bodega con ese nombre.';

/** §2.e del #86: clave propia. **No se reusa `inventario/ajustar`**, que es la del #88. */
export const PERMISO_BODEGAS = 'inventario/bodegas';

export const MODULO_BITACORA = 'inventario';
export const ACCION_BODEGA_ALTA = 'Alta de bodega';
export const ACCION_BODEGA_MODIFICACION = 'Modificación de bodega';
export const ACCION_BODEGA_ESTADO = 'Cambio de estado de bodega';
