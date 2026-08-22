/* ------------------------------------------------------------------
   Pagos (#111 al #113)
   ------------------------------------------------------------------ */

export const CLAVE_REGISTRAR_PAGO = 'pagos/registrar';

export const TITULO_REGISTRAR_PAGO = 'Registrar pago';
export const ETIQUETA_COBRAR = 'Cobrar';

/** Criterio 5 del #111, literal exacto. */
export const MENSAJE_PAGO_REGISTRADO = 'Pago registrado correctamente.';
/** Criterio 3 del #111, literal exacto. El servidor devuelve el mismo texto. */
export const MENSAJE_SUMA_NO_COINCIDE = 'La suma de las formas de pago no coincide con el monto.';
/** Criterio 4 del #111, literal exacto. */
export const MENSAJE_MONTO_SUPERA_SALDO = 'El monto supera el saldo pendiente de la factura.';

export const MENSAJE_PAGO_FALLIDO = 'No se pudo registrar el pago.';
export const MENSAJE_SIN_FORMAS = 'Agregá al menos una forma de pago.';
export const MENSAJE_FORMAS_CARGA_FALLIDA = 'No se pudieron cargar las formas de pago.';

/**
 * §2.a del #111 — **el combinado no queda agrupado.**
 *
 * Cada fila de `PagosFacturas` lleva una sola forma de pago, y no hay columna que diga «estas dos filas
 * son el mismo cobro». Para cuadrar caja alcanza —lo que importa es el total por forma—, pero el acto de
 * cobro no se puede reconstruir después. El #113 las va a listar por separado.
 */
export const AVISO_COMBINADO_SIN_AGRUPAR =
    'Un pago combinado se guarda como una línea por forma de pago: el detalle las muestra por separado.';

/**
 * §2.a del #111 — qué significa la forma `Crédito`, **decidido y escrito**.
 *
 * `PagosFacturas` no tiene cómo marcar una fila como «no cobrada»: cualquier fila baja el saldo. Así que
 * un pago con forma `Crédito` salda la factura contra el documento que el cliente firmó. Si el negocio
 * necesita distinguirlo, hace falta una columna.
 */
export const AVISO_CREDITO = 'Un pago con forma «Crédito» baja el saldo igual que los demás: la factura queda saldada contra el documento firmado.';
