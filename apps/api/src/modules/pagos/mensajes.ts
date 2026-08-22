/** Literales y claves del módulo de pagos (#111 al #113). */

export const MODULO_BITACORA = 'Pagos';
export const ACCION_PAGO_REGISTRADO = 'Pago registrado';

export const PERMISO_REGISTRAR_PAGO = 'pagos/registrar';

/** Criterio 3 del #111, literal exacto. */
export const MENSAJE_SUMA_NO_COINCIDE = 'La suma de las formas de pago no coincide con el monto.';
/** Criterio 4 del #111, literal exacto. */
export const MENSAJE_MONTO_SUPERA_SALDO = 'El monto supera el saldo pendiente de la factura.';

export const MENSAJE_MONTO_INVALIDO = 'El monto del pago debe ser mayor que cero.';
export const MENSAJE_SIN_FORMAS = 'Debe indicar al menos una forma de pago.';
export const MENSAJE_MONTO_DE_FORMA = 'Cada forma de pago debe llevar un monto mayor que cero.';
export const MENSAJE_FORMA_INVALIDA = 'Debe indicar una forma de pago válida.';
export const MENSAJE_USUARIO_INEXISTENTE = 'El usuario que recibe el pago no existe.';
export const MENSAJE_FACTURA_INEXISTENTE = 'La factura indicada no existe.';
export const MENSAJE_FACTURA_ANULADA = 'La factura está anulada y no admite pagos.';
