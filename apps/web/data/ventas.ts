/**
 * Literales y constantes del módulo de ventas (#101, y base del #102 al #105).
 */

export const TITULO_VENTAS = 'Ventas';

/* --- Literales exactos de los criterios --- */

/**
 * Criterio 3 — **el mismo literal del criterio 2 del #70.**
 *
 * No se inventa una redacción nueva: el #68 y el #70 ya declararon la misma constante con textos
 * distintos y al integrar quedó una sola, así que una pantalla mostraba el mensaje de otro tiquete.
 */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La existencia disponible es insuficiente.';

/** Criterio 5. */
export const MENSAJE_VENTA_REGISTRADA = 'Venta registrada correctamente.';

/* --- Mensajes de la pantalla --- */

export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las ventas, intente nuevamente.';
export const MENSAJE_GUARDADO_FALLIDO = 'No se pudo registrar la venta, intente nuevamente.';
export const MENSAJE_SIN_VENTAS = 'Todavía no hay ventas registradas.';
export const MENSAJE_SIN_VENTAS_FILTRADAS = 'Ninguna venta coincide con la búsqueda.';
export const MENSAJE_SIN_LINEAS = 'Agregá al menos un producto.';
export const MENSAJE_DESCUENTO_SUPERA_LINEA = 'El descuento no puede superar el importe de la línea.';

/** §2.a — `Ventas.ClienteID` es `NOT NULL`, así que la venta de mostrador va al cliente genérico. */
export const AVISO_CLIENTE_CONTADO = 'Sin cliente elegido, la venta queda a nombre del cliente genérico de contado.';

/**
 * Criterio 2 — **la existencia restante se muestra al armar la línea**, no después de guardar.
 */
export const ETIQUETA_EXISTENCIA_DISPONIBLE = 'Existencia disponible';
export const ETIQUETA_EXISTENCIA_RESTANTE = 'Quedaría en';

/** §2.d — el límite sale de `ConfiguracionesGenerales`, no de una constante del front. */
export const MENSAJE_DESCUENTO_SOBRE_LIMITE = 'El descuento supera el límite permitido y requiere autorización.';
export const CLAVE_APLICAR_DESCUENTO = 'ventas/aplicar-descuento';
export const CLAVE_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';

export const TITULO_AUTORIZAR_NEGATIVO = 'Vender sin existencia';
export const MENSAJE_MOTIVO_REQUERIDO = 'Indicá el motivo de la autorización.';
export const AVISO_VENTA_SIN_EXISTENCIA = 'La venta va a dejar la existencia de algún producto por debajo de cero. La excepción queda registrada en la bitácora con tu usuario y el motivo.';
export const LARGO_MOTIVO = 300;

/** Reconoce los dos rechazos que la pantalla puede resolver ofreciendo la autorización. */
export const esFaltaDeExistencia = (mensaje: string): boolean =>
    /existencia disponible es insuficiente|motivo de la autorizaci[óo]n/i.test(mensaje);

export const esDescuentoSobreLimite = (mensaje: string): boolean => /descuento supera el l[íi]mite/i.test(mensaje);

export const severidadDeEstadoVenta = (estado: string | null): 'success' | 'danger' | 'info' =>
    estado === 'Confirmada' ? 'success' : estado === 'Anulada' ? 'danger' : 'info';

/* ------------------------------------------------------------------
   #102 — Comprobante de la venta
   ------------------------------------------------------------------ */

/** Criterio 3, literal exacto. */
export const MENSAJE_YA_TIENE_COMPROBANTE = 'La venta ya tiene un comprobante generado.';

/** Criterio 1. */
export const MENSAJE_SOLO_VENTA_CONFIRMADA = 'Solo se puede generar el comprobante de una venta confirmada.';

/** Criterio 5. */
export const MENSAJE_COMPROBANTE_FALLIDO = 'No se pudo generar el comprobante, intente nuevamente.';

export const MENSAJE_COMPROBANTE_GENERADO = 'Comprobante generado correctamente.';
export const TITULO_COMPROBANTE = 'Comprobante de la venta';
export const CLAVE_FACTURAR = 'facturas/registrar';

/**
 * §2.c — **el PDF es el #109 [FAC-04]**, no este tiquete.
 *
 * Meter una librería de PDF acá y otra allá deja dos formatos. Esta pantalla muestra el comprobante;
 * imprimirlo llega con el #109.
 */
export const AVISO_PDF_ES_OTRO_TIQUETE = 'La impresión en PDF se agrega con el tiquete de impresión de facturas.';

/** El saldo con el que nace la factura, y por qué. */
export const AVISO_SALDO_INICIAL = 'La factura nace con el total pendiente: el cobro se registra aparte, en pagos.';

export const esYaTieneComprobante = (mensaje: string): boolean => /ya tiene un comprobante/i.test(mensaje);

/* ------------------------------------------------------------------
   #103 — Devolución de venta
   ------------------------------------------------------------------ */

/**
 * Criterio 2, literal exacto.
 *
 * **Hoy no se puede disparar desde la pantalla.** `DevolucionesVentas` no tiene columna `Cantidad`,
 * así que se devuelve la línea completa y la cantidad nunca puede superar la vendida. El literal está
 * y el procedimiento lo valida, para el día que llegue la columna.
 */
export const MENSAJE_CANTIDAD_SUPERA_VENDIDA = 'La cantidad devuelta no puede superar la vendida.';

export const TITULO_DEVOLUCION = 'Devolución de venta';
export const MENSAJE_DEVOLUCION_REGISTRADA = 'Devolución registrada correctamente.';
export const MENSAJE_DEVOLUCION_FALLIDA = 'No se pudo registrar la devolución, intente nuevamente.';
export const MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO = 'Indicá el motivo de la devolución.';
export const MENSAJE_SIN_LINEAS_DEVOLVIBLES = 'Todas las líneas de esta venta ya fueron devueltas.';

/**
 * §2.a — **la cantidad se muestra y no se edita.**
 *
 * `DevolucionesVentas` no tiene dónde guardarla, así que la devolución es de la línea completa. Está
 * pedida como columna; el día que exista sólo hay que habilitar el campo.
 */
export const AVISO_DEVOLUCION_TOTAL = 'La devolución es de la línea completa: el sistema todavía no puede registrar devoluciones parciales.';

/** §2.c — el saldo baja, el total no. */
export const AVISO_SALDO_FACTURA = 'Si la venta tiene factura, su saldo pendiente baja; el total de la factura no se modifica.';

/* ------------------------------------------------------------------
   #104 — Anular venta con autorización
   ------------------------------------------------------------------ */

/** Criterio 2, literal exacto. */
export const CONFIRMAR_ANULACION_VENTA = '¿Desea anular esta venta?';

export const MENSAJE_VENTA_ANULADA_OK = 'Venta anulada correctamente.';
export const MENSAJE_ANULACION_VENTA_FALLIDA = 'No se pudo anular la venta, intente nuevamente.';
export const MENSAJE_MOTIVO_ANULACION_VENTA = 'Indicá el motivo de la anulación.';
export const CLAVE_ANULAR_VENTA = 'ventas/anular';
export const TITULO_ANULAR_VENTA = 'Anular venta';
export const LARGO_MOTIVO_ANULACION_VENTA = 300;

/**
 * §2.b — **el motivo vive sólo en la bitácora.**
 *
 * `Ventas` no tiene `MotivoAnulacion`, ni `FechaAnulacion`, ni `UsuarioAnulaID`. Las tres están
 * pedidas; mientras tanto el motivo se lee de `Bitacoras`, que es lo que hace el criterio 4 del #105.
 */
export const AVISO_MOTIVO_SOLO_BITACORA = 'El motivo queda registrado en la bitácora con tu usuario y la fecha: la venta no tiene un campo propio para guardarlo.';

/** §2.c — se rechaza en vez de descontar lo ya devuelto. */
export const AVISO_ANULACION_REPONE = 'Al anular, los productos vuelven al inventario con un movimiento contrario. El movimiento original no se borra.';

/* ------------------------------------------------------------------
   #105 — Consultar ventas
   ------------------------------------------------------------------ */

/** Criterio 5, literal exacto. La pantalla ofrece **Reintentar** al lado. */
export const MENSAJE_VENTAS_FALLIDAS = 'No se pudieron cargar las ventas, intente nuevamente.';

export const TITULO_DETALLE_VENTA = 'Detalle de la venta';
export const ETIQUETA_ANULADA = 'Anulada';

/**
 * §2.c — **el precio del detalle es el de la venta, no el del catálogo de hoy.**
 *
 * Sale de `DetallesVentas.PrecioUnitario`; de `Productos` sólo el nombre y el código. Mostrar el precio
 * de hoy en una venta vieja es el error que el #98 advierte para el costo de referencia.
 */
export const AVISO_PRECIOS_HISTORICOS = 'Los precios son los que se aplicaron en esta venta, aunque el catálogo haya cambiado desde entonces.';

/** §2.a — el motivo de la anulación se lee de la bitácora: `Ventas` no tiene la columna. */
export const AVISO_MOTIVO_DESDE_BITACORA = 'El motivo se lee de la bitácora: la venta no tiene un campo propio para guardarlo.';
export const MENSAJE_SIN_MOTIVO = 'No se registró un motivo para esta anulación.';
