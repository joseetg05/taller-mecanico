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
