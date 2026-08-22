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

/* --- Movimientos de inventario (#87) --- */

/** Criterio 4 del #87, literal exacto. */
export const MENSAJE_EXISTENCIA_NEGATIVA = 'La operación dejaría la existencia en negativo.';

/** Criterio 5 del #87, literal exacto. */
export const MENSAJE_MOVIMIENTO_REGISTRADO = 'Movimiento registrado correctamente.';

export const MENSAJE_CANTIDAD_INVALIDA = 'La cantidad del movimiento debe ser mayor que cero.';
export const MENSAJE_PRODUCTO_INVALIDO = 'El producto seleccionado no existe o está inactivo.';
export const MENSAJE_TIPO_INVALIDO = 'El tipo de movimiento indicado no existe o está inactivo.';

/**
 * §2.d del #87: **el traslado no se registra por acá.**
 *
 * Es el único de los nueve tipos que toca **dos** bodegas y por lo tanto genera **dos** movimientos.
 * Rechazarlo con el camino que sí sirve es lo mismo que el #71 hace con `'Entregada'`.
 */
export const MENSAJE_USE_TRASLADO = 'Para un traslado entre bodegas use la acción de traslado.';

/**
 * §2.c del #87 — **la clave es la del #68, no una nueva.**
 *
 * El documento propone `inventario/existencia-negativa`; el #68 ya creó `inventario/autorizar-negativo`
 * y el #70 lo usa. **Dos claves para autorizar lo mismo dejarían la mitad de los roles autorizando y la
 * otra mitad no.** El #93 define la definitiva; si elige otro nombre, es un renombre en un lugar.
 *
 * Y la autorización es **un permiso, no una casilla del cuerpo**: si el front manda la marca y la API la
 * pasa tal cual, el control no existe.
 */
export const PERMISO_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';

export const ACCION_MOVIMIENTO = 'Registro de movimiento de inventario';
