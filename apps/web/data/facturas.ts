/**
 * Literales y constantes del módulo de facturación (#106, y base del #107 al #110).
 */

export const TITULO_FACTURAS = 'Facturas';

/* --- Literales exactos de los criterios --- */

/** Criterio 5 del #106. */
export const MENSAJE_FACTURA_GENERADA = 'Factura generada correctamente.';

/** Criterio 5 del #106. */
export const MENSAJE_FACTURA_FALLIDA = 'No se pudo generar la factura, intente nuevamente.';

/** Criterio 3 del #106 — el mismo límite y la misma clave que el #101. */
export const MENSAJE_DESCUENTO_SOBRE_LIMITE = 'El descuento supera el límite permitido y requiere autorización.';

/* --- Mensajes de la pantalla --- */

export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las facturas, intente nuevamente.';
export const MENSAJE_SIN_FACTURAS = 'Todavía no hay facturas emitidas.';
export const MENSAJE_SIN_FACTURAS_FILTRADAS = 'Ninguna factura coincide con la búsqueda.';
export const MENSAJE_SIN_DETALLE = 'Agregá al menos un producto o servicio.';

export const CLAVE_FACTURAR = 'facturas/registrar';
export const CLAVE_APLICAR_DESCUENTO = 'ventas/aplicar-descuento';

export const TITULO_DETALLE_FACTURA = 'Detalle de la factura';
export const TITULO_NUEVA_FACTURA = 'Nueva factura';

/** Los cuatro orígenes del criterio 1, expresados con las dos columnas nullable. */
export const ORIGENES = [
    { label: 'Servicios independientes', value: 'servicios' },
    { label: 'Orden de trabajo', value: 'orden' },
    { label: 'Venta directa', value: 'venta' }
];

/**
 * §2.b — **dos de los trece datos del criterio 2 no tienen columna.**
 *
 * - **Forma de pago**: `Facturas` no la tiene; vive en `PagosFacturas`, y la factura nace sin pago.
 *   Se muestra desde sus pagos (vacía hasta que el #111 registre uno).
 * - **Mano de obra**: no hay columna ni forma de derivarla. Está pedida y hoy no se muestra.
 */
export const AVISO_FORMA_PAGO_EN_PAGOS = 'La forma de pago se registra al cobrar: la factura nace pendiente y sin pagos.';
export const AVISO_SIN_MANO_DE_OBRA = 'La factura todavía no separa la mano de obra: el esquema no tiene dónde guardarla.';

export const ESTADO_PENDIENTE = 'Pendiente de pago';
export const ESTADO_PAGADA = 'Pagada';
export const ESTADO_ANULADA = 'Anulada';

export const severidadDeEstadoFactura = (estado: string | null): 'success' | 'warning' | 'danger' | 'info' =>
    estado === ESTADO_PAGADA ? 'success' : estado === ESTADO_ANULADA ? 'danger' : estado === ESTADO_PENDIENTE ? 'warning' : 'info';

export const esDescuentoSobreLimite = (mensaje: string): boolean => /descuento supera el l[íi]mite/i.test(mensaje);
