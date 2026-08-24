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

/* --- Ajustes y producto dañado (#88) --- */

/**
 * Criterio 5 del #88, literal exacto.
 *
 * §2.d: **es la misma validación que el criterio 4 del #87 con otro texto.** En vez de escribir dos
 * validaciones paralelas, el literal viaja al procedimiento general y cada llamador manda el suyo.
 */
export const MENSAJE_AJUSTE_SUPERA_EXISTENCIA = 'El ajuste supera la existencia disponible.';

export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo del ajuste.';
export const MENSAJE_AJUSTE_CERO = 'El ajuste debe ser distinto de cero.';
export const MENSAJE_FALTA_TIPO_AJUSTE = 'Falta configurar el catálogo de tipos de movimiento de inventario.';

export const MENSAJE_AJUSTE_REGISTRADO = 'Ajuste registrado correctamente.';
export const MENSAJE_DANIO_REGISTRADO = 'Baja por producto dañado registrada.';

/**
 * §2.b del #88 — **la clave ya existía; no se crea otra.**
 *
 * `inventario/ajustar` está sembrada desde el #22 y es exactamente la que el criterio 2 nombra. Lo que
 * este tiquete revisa es **a qué roles está asignada** (Administrador y Supervisor), sin quitársela a
 * nadie: quitar un permiso que alguien ya usa no es de este tiquete.
 */
export const PERMISO_AJUSTAR = 'inventario/ajustar';

export const ACCION_AJUSTE = 'Ajuste de inventario';
export const ACCION_DANIO = 'Baja por producto dañado';

/* --- Traslados entre bodegas (#89) --- */

/** Criterio 2 del #89, literal exacto. Es una comparación de dos enteros: la API la hace igual. */
export const MENSAJE_MISMA_BODEGA = 'La bodega de origen y destino no pueden ser la misma.';

/**
 * Criterio 3 del #89, literal exacto.
 *
 * §2.b: **por bodega, no total.** El producto puede tener 50 unidades y sólo 2 en la bodega de la que se
 * quiere sacar. Y acá **no hay autorización que salte la validación**: si el material no estaba en el
 * origen, no se movió. No es una decisión de negocio, es aritmética.
 */
export const MENSAJE_ORIGEN_SIN_EXISTENCIA = 'La bodega de origen no tiene existencia suficiente.';

/** Criterio 5 del #89, literal exacto. */
export const MENSAJE_TRASLADO_REGISTRADO = 'Traslado registrado correctamente.';

export const MENSAJE_CANTIDAD_TRASLADO_INVALIDA = 'La cantidad del traslado debe ser mayor que cero.';
export const MENSAJE_BODEGA_INACTIVA = 'La bodega indicada no existe o está inactiva.';

/**
 * §2.c del #89 — **el traslado son dos filas con un solo tipo.**
 *
 * `DocumentoReferencia` es lo único que liga el par (`TRA-<año>-<4 dígitos>`): sin él, la lista muestra
 * dos filas idénticas salvo la bodega y nadie puede reconstruir el traslado.
 */
export const PREFIJO_TRASLADO = 'TRA-';

export const ACCION_TRASLADO = 'Traslado entre bodegas';

/* --- Actualización automática de existencias (#90) --- */

/**
 * §2.a del #90 — **de las tres fuentes del criterio, dos no existen todavía.**
 *
 * Las compras son el **#96** en adelante y las ventas el **#101**: `Compras` y `Ventas` están vacías y no
 * hay `compras.sql` ni `ventas.sql`. Así que este tiquete **construye el contrato, no los tres
 * llamadores** — y el contrato está escrito en el encabezado de `sql/procedimientos/inventario.sql`.
 *
 * Lo que sí funciona hoy es el criterio 3: el consumo de repuestos del **#70** ya descuenta por el camino
 * correcto —`sp_MovimientosInventario_Insertar`, con el código de la orden como documento— y **no escribe
 * `ExistenciasProductos` por su cuenta**. Medido.
 */
export const MENSAJE_ALERTA_MINIMO = 'Existencia mínima';

/** Criterio 5 del #90: la alerta es **best-effort**; que falle no debe tumbar un consumo de repuestos. */
export const MENSAJE_NOTIFICACION_INEXISTENTE = 'La notificación indicada no existe.';

export const ACCION_NOTIFICACION_LEIDA = 'Alerta de inventario marcada como leída';

/* --- Kardex de movimientos (#92) --- */

/** El kardex de un producto que no existe. **404**: el registro no está (§4.3). */
export const MENSAJE_PRODUCTO_INEXISTENTE = 'El producto indicado no existe.';

/** Criterio 5 del #92. Literal exacto, y la pantalla ofrece reintentar. */
export const MENSAJE_KARDEX_FALLIDO = 'No se pudo cargar el kardex, intente nuevamente.';

/* --- Autorización de existencia negativa (#93) --- */

/**
 * Criterio 2, literal exacto. Es lo que ve **quien no tiene el permiso**.
 *
 * Va junto con el literal del bloqueo, no en su lugar: el bloqueo dice **qué pasó** («La existencia
 * disponible es insuficiente.») y éste dice **qué hacer**. Los dos son verdad y hoy sólo se mostraba
 * el primero, así que el operador no se enteraba de que la autorización existía.
 */
export const MENSAJE_REQUIERE_AUTORIZACION = 'Requiere autorización de un supervisor para continuar.';

/** Criterio 3: la excepción sin explicación es justo lo que este tiquete vino a cerrar. */
export const MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO = 'Debe indicar el motivo de la autorización de existencia negativa.';

/**
 * Criterio 4 — la acción con la que la excepción queda **encontrable** en la bitácora.
 *
 * Medido: `Bitacoras` tiene un `CHECK` que sólo admite `INSERT`, `UPDATE`, `DELETE` o `NULL` en
 * `TipoOperacion`, así que **el documento del #93 pide distinguirla por ahí y la base no lo permite**.
 * Se distingue por `Accion`, que es `varchar(100)` libre: la consulta «todas las veces que se autorizó
 * negativo» es `WHERE Accion = 'Autorización de existencia negativa'`.
 */
export const ACCION_AUTORIZACION_NEGATIVO = 'Autorización de existencia negativa';
