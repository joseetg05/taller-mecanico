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

/* ------------------------------------------------------------------
   #112 — el cuadre de la factura
   ------------------------------------------------------------------ */

export const TITULO_PAGOS_Y_SALDO = 'Pagos y saldo';
export const ETIQUETA_FACTURADO = 'Total facturado';
export const ETIQUETA_PAGADO = 'Total pagado';
export const ETIQUETA_SALDO = 'Saldo pendiente';

export const MENSAJE_CUADRE_FALLIDO = 'No se pudo calcular el saldo de la factura.';

/**
 * Criterio 5 — el aviso, **no un error**: la factura se sigue viendo.
 *
 * El texto exacto lo manda el servidor; éste es el respaldo si la llamada no llegó a responder.
 */
export const MENSAJE_DISCREPANCIA = 'El saldo guardado no coincide con la diferencia entre el total y los pagos registrados.';

/**
 * Criterio 4 del #112 — **bloqueado por esquema, y dicho en la pantalla.**
 *
 * `PagosFacturas` no tiene `EstadoPagoID` ni campo de anulación. Borrar la fila contradice la regla de
 * no borrar histórico, y un pago negativo ensucia el arqueo del #113. Se pide la columna —`EstadosPagos`
 * ya existe sembrada y sin usar— y mientras tanto no se ofrece anular.
 */
export const AVISO_SIN_ANULAR_PAGOS =
    'Los pagos registrados no se pueden anular todavía: la tabla de pagos no tiene cómo marcarlos como anulados.';

/* ------------------------------------------------------------------
   #113 — la consulta de pagos (arqueo de caja)
   ------------------------------------------------------------------ */

export const CLAVE_CONSULTAR_PAGOS = 'pagos/consultar';

export const TITULO_PAGOS = 'Pagos';
export const TITULO_ARQUEO = 'Total cobrado por forma de pago';

/** Criterio 5, literal exacto. */
export const MENSAJE_PAGOS_FALLIDOS = 'No se pudieron cargar los pagos, intente nuevamente.';

export const MENSAJE_SIN_PAGOS_REGISTRADOS = 'Todavía no hay pagos registrados.';
export const MENSAJE_SIN_PAGOS_FILTRADOS = 'Ningún pago coincide con los filtros.';

/**
 * §2.a del #113 — **un pago combinado se ve como varias líneas.**
 *
 * Es consecuencia directa de que `PagosFacturas` guarde una forma por fila y no tenga columna
 * agrupadora (ver `AVISO_COMBINADO_SIN_AGRUPAR`). Para el arqueo está bien —lo que importa es el total
 * por forma—, pero conviene decirlo para que no se lea como filas duplicadas.
 */
export const AVISO_COMBINADO_EN_LISTA = 'Un pago combinado aparece como una línea por forma de pago: no son filas repetidas.';

/** El arqueo se calcula en el servidor sobre **todo el rango filtrado**, no sobre la página. */
export const AVISO_ARQUEO_DEL_RANGO = 'El total corresponde a todos los pagos del filtro, no sólo a los de esta página.';
