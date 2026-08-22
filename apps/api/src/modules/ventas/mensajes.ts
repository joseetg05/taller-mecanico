/**
 * Literales y constantes del módulo de ventas (#101, y base del #102 al #105).
 *
 * **Rango de códigos: `518xx`** (guía §4.3, T3 de `docs/DUDAS-66-90.md`).
 */

export const MODULO_BITACORA = 'ventas';

/* --- Literales exactos de los criterios --- */

/**
 * Criterio 3 del #101 — **el mismo literal del criterio 2 del #70.**
 *
 * No se redeclara con otro texto: el #68 y el #70 ya declararon la misma constante con redacciones
 * distintas y al integrar quedó una sola, así que el consumo mostraba el mensaje del otro tiquete.
 * Éste es el texto que el procedimiento manda como `@MensajeNegativo`, y el que la pantalla reconoce.
 */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La existencia disponible es insuficiente.';

/** Criterio 5 del #101. */
export const MENSAJE_VENTA_REGISTRADA = 'Venta registrada correctamente.';

export const MENSAJE_CLIENTE_INEXISTENTE = 'El cliente indicado no existe.';
export const MENSAJE_VENDEDOR_REQUERIDO = 'Debe indicar el vendedor de la venta.';
export const MENSAJE_FORMA_PAGO_REQUERIDA = 'Debe indicar una forma de pago válida.';
export const MENSAJE_SIN_PRODUCTOS = 'Debe agregar al menos un producto a la venta.';
export const MENSAJE_CANTIDAD_O_PRECIO_INVALIDO = 'La cantidad debe ser mayor que cero y el precio y el descuento no pueden ser negativos.';
export const MENSAJE_PRODUCTO_INEXISTENTE = 'Alguno de los productos indicados no existe.';
export const MENSAJE_SIN_BODEGA = 'Uno de los productos no tiene bodega asignada: indique la bodega de salida.';
export const MENSAJE_DESCUENTO_SUPERA_LINEA = 'El descuento de una línea no puede superar su importe.';

/**
 * §2.d — el límite de descuento.
 *
 * El procedimiento lanza un literal fijo (ver el comentario del `THROW 51809`); **el porcentaje lo
 * agrega el servicio**, que sí conoce la configuración.
 */
export const MENSAJE_DESCUENTO_SOBRE_LIMITE = 'El descuento supera el límite permitido y requiere autorización.';

export const MENSAJE_FALTA_ESTADO = 'Falta el estado inicial en el catálogo. Aplique sql/procedimientos/ventas.sql.';
export const MENSAJE_VENTA_INEXISTENTE = 'La venta indicada no existe.';
export const MENSAJE_VENTA_ANULADA = 'No se pueden agregar líneas a una venta anulada.';

/* --- Acciones de bitácora --- */

export const ACCION_ALTA = 'Registro de venta';
export const ACCION_LINEA_AGREGADA = 'Línea agregada a la venta';

/* --- Claves de permiso de otros módulos que este consume --- */

/** Del #93. La comprobación la hace el servicio con la sesión, nunca el cuerpo. */
export const PERMISO_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';

/** Sembrada y asignada desde antes de este bloque (§2.d). */
export const PERMISO_APLICAR_DESCUENTO = 'ventas/aplicar-descuento';

/* --- #102: comprobante de la venta --- */

/** Criterio 3 del #102, literal exacto. La respuesta trae **el id y el código** de la existente. */
export const MENSAJE_YA_TIENE_COMPROBANTE = 'La venta ya tiene un comprobante generado.';

/** Criterio 1 del #102. */
export const MENSAJE_SOLO_VENTA_CONFIRMADA = 'Solo se puede generar el comprobante de una venta confirmada.';

/** Criterio 5 del #102. */
export const MENSAJE_COMPROBANTE_FALLIDO = 'No se pudo generar el comprobante, intente nuevamente.';

export const MENSAJE_COMPROBANTE_GENERADO = 'Comprobante generado correctamente.';

export const ACCION_COMPROBANTE = 'Generación de comprobante de venta';

/* --- #103: devolución de venta --- */

/**
 * Criterio 2 del #103, literal exacto.
 *
 * **Hoy no se puede disparar desde la pantalla.** `DevolucionesVentas` no tiene `Cantidad`, así que la
 * devolución es siempre de la línea completa y la cantidad devuelta nunca puede superar la vendida.
 * El procedimiento lo valida igual, para el día que llegue la columna.
 */
export const MENSAJE_CANTIDAD_SUPERA_VENDIDA = 'La cantidad devuelta no puede superar la vendida.';

export const MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO = 'Debe indicar el motivo de la devolución.';
export const MENSAJE_LINEA_INEXISTENTE = 'La línea de venta indicada no existe.';
export const MENSAJE_CANTIDAD_DEVUELTA_INVALIDA = 'La cantidad devuelta debe ser mayor que cero.';
export const MENSAJE_VENTA_ANULADA_DEVOLUCION = 'No se puede registrar una devolución sobre una venta anulada.';
export const MENSAJE_SIN_BODEGA_DEVOLUCION = 'El producto no tiene bodega asignada: indique la bodega de entrada.';
export const MENSAJE_FALTA_TIPO_DEVOLUCION = "Falta el tipo de movimiento 'Devolución de cliente' en el catálogo.";
export const MENSAJE_LINEA_YA_DEVUELTA = 'Esta línea de la venta ya tiene una devolución registrada.';

/** §2.c: con la factura pagada, bajar el saldo lo dejaría negativo. Eso es el #110. */
export const MENSAJE_FACTURA_PAGADA = 'La factura de esta venta ya está pagada: la devolución debe tramitarse anulando la factura.';

export const MENSAJE_DEVOLUCION_REGISTRADA = 'Devolución registrada correctamente.';
export const ACCION_DEVOLUCION = 'Devolución de venta';
