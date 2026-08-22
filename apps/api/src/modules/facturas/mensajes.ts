/**
 * Literales y constantes del módulo de facturación (#106, y base del #107 al #110).
 *
 * **Rango de códigos: `519xx`** (guía §4.3).
 */

export const MODULO_BITACORA = 'facturas';

/* --- Literales exactos de los criterios --- */

/** Criterio 5 del #106. */
export const MENSAJE_FACTURA_GENERADA = 'Factura generada correctamente.';

/** Criterio 5 del #106. */
export const MENSAJE_FACTURA_FALLIDA = 'No se pudo generar la factura, intente nuevamente.';

/** Criterio 3 del #106 — **el mismo límite y la misma clave que el #101.** */
export const MENSAJE_DESCUENTO_SOBRE_LIMITE = 'El descuento supera el límite permitido y requiere autorización.';

export const MENSAJE_CLIENTE_INEXISTENTE = 'El cliente indicado no existe.';
export const MENSAJE_VENTA_YA_FACTURADA = 'La venta ya tiene un comprobante generado.';
export const MENSAJE_SIN_DETALLE = 'La factura debe tener al menos un producto o servicio.';
export const MENSAJE_FALTA_ESTADO = 'Falta el estado inicial en el catálogo. Aplique sql/procedimientos/facturas.sql.';
export const MENSAJE_FACTURA_INEXISTENTE = 'La factura indicada no existe.';
export const MENSAJE_SOLO_PENDIENTE = 'Solo se puede modificar el detalle de una factura pendiente.';
export const MENSAJE_CANTIDAD_O_PRECIO = 'La cantidad debe ser mayor que cero y el precio no puede ser negativo.';
export const MENSAJE_PRODUCTO_INEXISTENTE = 'El producto indicado no existe.';
export const MENSAJE_SERVICIO_INEXISTENTE = 'El servicio indicado no existe.';

/* --- Acciones de bitácora --- */

export const ACCION_ALTA = 'Emisión de factura';
export const ACCION_LINEA_AGREGADA = 'Línea agregada a la factura';

/**
 * La clave del límite de descuento — **la del módulo de ventas, no una nueva.**
 *
 * Dos claves para el mismo descuento dejarían la mitad de los roles autorizando y la otra mitad no; es
 * la misma lección de T5 con `inventario/autorizar-negativo`.
 */
export const PERMISO_APLICAR_DESCUENTO = 'ventas/aplicar-descuento';

/** El estado con el que nace, según el criterio 5. */
export const ESTADO_PENDIENTE = 'Pendiente';

/* --- #107: estado y saldo --- */

/**
 * Los cinco estados del criterio 1, **exactos**.
 *
 * §2.a: el nombre es el contrato. El #104 busca `'Pagada'` para bloquear la anulación de la venta y el
 * #110 filtra por estado; un `Pagado` en vez de `Pagada` rompe los dos **en silencio**.
 */
export const ESTADOS_FACTURA = ['Pendiente', 'Parcialmente pagada', 'Pagada', 'Anulada', 'Reembolsada'] as const;

export type EstadoDeFacturaNombre = (typeof ESTADOS_FACTURA)[number];

/** Criterio 4 del #107. */
export const MENSAJE_PAGADA_NO_SE_ELIMINA = 'Una factura pagada no se puede eliminar.';

/** El proyecto no borra documentos: los anula (#108). */
export const MENSAJE_FACTURAS_NO_SE_ELIMINAN = 'Las facturas no se eliminan: se anulan para conservar el histórico.';

/** Criterio 5 del #107 — el cambio de estado queda en la bitácora con el valor anterior y el nuevo. */
export const ACCION_CAMBIO_ESTADO = 'Cambio de estado de factura';

/* --- #108: anular factura --- */

/** Criterio 1 del #108, literal exacto de la confirmación. */
export const CONFIRMAR_ANULACION_FACTURA = '¿Desea anular esta factura?';

/** Criterio 3 del #108. */
export const MENSAJE_FACTURA_ANULADA = 'Factura anulada correctamente.';

/** Criterio 5 del #108. */
export const MENSAJE_ANULACION_FALLIDA = 'No se pudo anular la factura, intente nuevamente.';

export const MENSAJE_MOTIVO_ANULACION_FACTURA = 'Debe indicar el motivo de la anulación.';
export const MENSAJE_FACTURA_YA_ANULADA = 'La factura ya fue anulada.';

/**
 * Criterio 3 — **la única fuente del motivo**, porque `Facturas` no tiene la columna.
 *
 * **No se cambia este literal sin cambiar `sp_Facturas_ObtenerMotivoAnulacion`**, que el #110 usa para
 * mostrarlo.
 */
export const ACCION_ANULACION_FACTURA = 'Anulación de factura';
