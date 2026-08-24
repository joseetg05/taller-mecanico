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

/**
 * Los cinco estados del criterio 1 del #107, **exactos**.
 *
 * §2.a: **el nombre es el contrato.** El #104 busca `Pagada` para bloquear la anulación de la venta y
 * el #110 filtra por estado; un `Pagado` en vez de `Pagada` rompe los dos en silencio.
 *
 * `Reembolsada` está en el catálogo aunque **hoy nada la produzca**: el criterio pide manejar los
 * cinco, y tenerlo completo es lo que permite que el reembolso sea sólo una transición más.
 */
export const ESTADO_PENDIENTE = 'Pendiente';
export const ESTADO_PARCIAL = 'Parcialmente pagada';
export const ESTADO_PAGADA = 'Pagada';
export const ESTADO_ANULADA = 'Anulada';
export const ESTADO_REEMBOLSADA = 'Reembolsada';

export const severidadDeEstadoFactura = (estado: string | null): 'success' | 'warning' | 'danger' | 'info' =>
    estado === ESTADO_PAGADA
        ? 'success'
        : estado === ESTADO_ANULADA || estado === ESTADO_REEMBOLSADA
          ? 'danger'
          : estado === ESTADO_PENDIENTE || estado === ESTADO_PARCIAL
            ? 'warning'
            : 'info';

/** Criterio 4 del #107. */
export const MENSAJE_PAGADA_NO_SE_ELIMINA = 'Una factura pagada no se puede eliminar.';
export const AVISO_NO_SE_ELIMINAN = 'Las facturas no se eliminan: se anulan para conservar el histórico.';

/** §2.b del #107 — el saldo se rearma desde los pagos, no se resta. */
export const AVISO_SALDO_DERIVADO = 'El saldo y el estado se recalculan desde los pagos registrados.';

export const esDescuentoSobreLimite = (mensaje: string): boolean => /descuento supera el l[íi]mite/i.test(mensaje);

/* ------------------------------------------------------------------
   #108 — Anular factura
   ------------------------------------------------------------------ */

/** Criterio 1, literal exacto. */
export const CONFIRMAR_ANULACION_FACTURA = '¿Desea anular esta factura?';

/** Criterio 3. */
export const MENSAJE_FACTURA_ANULADA = 'Factura anulada correctamente.';

/** Criterio 5. */
export const MENSAJE_ANULACION_FALLIDA = 'No se pudo anular la factura, intente nuevamente.';

export const MENSAJE_MOTIVO_ANULACION_FACTURA = 'Indicá el motivo de la anulación.';
export const CLAVE_ANULAR_FACTURA = 'facturas/anular';
export const TITULO_ANULAR_FACTURA = 'Anular factura';
export const LARGO_MOTIVO_ANULACION = 300;

/**
 * §2.c — **lo que la anulación no hace**, dicho en la pantalla porque nadie lo adivina.
 *
 * No devuelve inventario —el #104 ya lo hace al anular la venta, y hacerlo dos veces duplicaría la
 * existencia— y no anula los pagos, porque `PagosFacturas` no tiene estado y borrarlos sería borrar
 * histórico.
 */
export const AVISO_ANULACION_NO_TOCA_INVENTARIO = 'Anular la factura no devuelve productos al inventario ni anula los pagos ya registrados.';

/** §2.b — el motivo vive sólo en la bitácora. */
export const AVISO_MOTIVO_FACTURA_EN_BITACORA = 'El motivo queda registrado en la bitácora con tu usuario y la fecha.';
export const MENSAJE_SIN_MOTIVO_FACTURA = 'No se registró un motivo para esta anulación.';

/* ------------------------------------------------------------------
   #109 — El PDF de la factura
   ------------------------------------------------------------------ */

/** Criterio 5, literal exacto. */
export const MENSAJE_PDF_FALLIDO = 'No se pudo generar el PDF, intente nuevamente.';

export const ETIQUETA_VER_PDF = 'Ver PDF';
export const TITULO_IMPRESION = 'Factura';

/**
 * §2.a — **el PDF se genera en el navegador, sin librería nueva.**
 *
 * El documento se arma como HTML con una hoja de estilos de impresión y se manda a `window.print()`;
 * el diálogo del sistema ofrece «Guardar como PDF». Alternativa descartada: Puppeteer en el servidor,
 * que arrastra Chromium (~300 MB) por un documento de una página.
 *
 * El costo honesto está en el criterio 4: **el márgen y el encabezado del navegador los pone el
 * diálogo**, no el sistema. La numeración y el contenido sí son idénticos.
 */
export const AVISO_IMPRESION_NAVEGADOR = 'Se abre el diálogo de impresión del navegador; desde ahí se puede guardar como PDF.';

/** Criterio 2 — la marca que impide confundir una anulada con una válida. */
export const MARCA_ANULADA = 'ANULADA';

/** §2.b — una factura sin pagos no tiene forma de pago, y eso se escribe en vez de dejarlo en blanco. */
export const SIN_FORMA_DE_PAGO = 'Pendiente de pago';

/* ------------------------------------------------------------------
   #110 — Consultar facturas
   ------------------------------------------------------------------ */

/** Criterio 5, literal exacto. */
export const MENSAJE_FACTURAS_FALLIDAS = 'No se pudieron cargar las facturas, intente nuevamente.';

export const TITULO_PAGOS_APLICADOS = 'Pagos aplicados';
export const MENSAJE_SIN_PAGOS = 'Esta factura no tiene pagos aplicados.';
export const ETIQUETA_CON_SALDO = 'Con saldo';

/**
 * §2.b — **«vencida» no se puede calcular: el criterio 3 se cumple a medias.**
 *
 * `Facturas` no tiene `FechaVencimiento` ni plazo de crédito, y el cliente tampoco tiene términos de
 * pago. Es el mismo hallazgo del #96 con las compras.
 *
 * Lo que sí se hace: destacar el saldo pendiente —esa mitad sí es computable— y mostrar la antigüedad
 * en días, sin afirmar que algo venció.
 */
export const AVISO_SIN_VENCIMIENTO_FACTURA =
    'El sistema destaca las facturas con saldo, pero no puede decir cuáles están vencidas: no guarda una fecha de vencimiento.';

/** A partir de acá la antigüedad se resalta, como contexto y no como veredicto. */
export const DIAS_PARA_RESALTAR = 30;
