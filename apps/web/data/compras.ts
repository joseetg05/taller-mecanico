/**
 * Literales y constantes del módulo de compras (#97, y base del #98 al #100).
 */

export const TITULO_COMPRAS = 'Compras';

/* --- Literales exactos de los criterios --- */

/** Criterio 3. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 5. */
export const MENSAJE_COMPRA_REGISTRADA = 'Compra registrada correctamente.';

/* --- Mensajes de la pantalla --- */

export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las compras, intente nuevamente.';
export const MENSAJE_GUARDADO_FALLIDO = 'No se pudo registrar la compra, intente nuevamente.';
export const MENSAJE_SIN_COMPRAS = 'Todavía no hay compras registradas.';
export const MENSAJE_SIN_COMPRAS_FILTRADAS = 'Ninguna compra coincide con la búsqueda.';
export const MENSAJE_SIN_LINEAS = 'Agregá al menos un producto.';
export const MENSAJE_ABONO_SUPERA_TOTAL = 'El monto abonado no puede superar el total de la compra.';
export const MENSAJE_FORMA_PAGO_REQUERIDA = 'Elegí la forma de pago.';

/**
 * §2.b — **las tres modalidades no se guardan: se derivan del saldo.**
 *
 * Acá sólo deciden qué pago se crea al registrar. Si la modalidad se almacenara como texto, el día que
 * alguien registre un abono la etiqueta quedaría mintiendo.
 */
export const MODALIDADES = [
    { label: 'De contado', value: 'contado' },
    { label: 'A crédito', value: 'credito' },
    { label: 'Parcialmente pagada', value: 'parcial' }
];

export const etiquetaDeModalidad = (modalidad: string): string => MODALIDADES.find((m) => m.value === modalidad)?.label ?? modalidad;

export const severidadDeModalidad = (modalidad: string): 'success' | 'warning' | 'info' =>
    modalidad === 'contado' ? 'success' : modalidad === 'parcial' ? 'warning' : 'info';

/**
 * §2.a — **la forma de pago no está en `Compras`.**
 *
 * La columna no existe: la forma vive en `PagosCompras`, una por abono. Es mejor que una columna en la
 * cabecera, porque una compra a crédito se paga en varios abonos con formas distintas.
 */
export const AVISO_FORMA_DE_PAGO = 'La forma de pago se registra con cada abono, no en la compra: una compra a crédito puede pagarse en varios pagos con formas distintas.';

/** El inventario **no se mueve al registrar**: eso es la confirmación (#98). */
export const AVISO_SIN_INVENTARIO = 'La compra queda pendiente de confirmación y todavía no modifica las existencias.';

/* --- Largos, medidos contra las columnas (§11.7) --- */

export const LARGO_NUM_FACTURA = 30;
export const LARGO_REFERENCIA = 50;

/* ------------------------------------------------------------------
   #98 — Confirmar compra y actualizar inventario
   ------------------------------------------------------------------ */

/** Criterio 3, literal exacto. */
export const MENSAJE_YA_CONFIRMADA = 'La compra ya fue confirmada.';

/** Criterio 4, literal exacto. */
export const MENSAJE_COMPRA_CONFIRMADA = 'Compra confirmada e inventario actualizado.';

/** Criterio 5, literal exacto. */
export const MENSAJE_CONFIRMACION_FALLIDA = 'No se pudo confirmar la compra, intente nuevamente.';

export const CONFIRMAR_COMPRA =
    '¿Confirmar esta compra? Las existencias de sus productos van a aumentar y se registra un movimiento de inventario por cada uno. La operación no se deshace desde acá: para revertirla hay que anular la compra.';

/** Los estados en los que la confirmación tiene sentido. Los ids **vienen del servidor** (§11.5). */
export const ESTADO_PENDIENTE = 'Pendiente de confirmación';
export const ESTADO_CONFIRMADA = 'Confirmada';
export const ESTADO_ANULADA = 'Anulada';

export const severidadDeEstado = (estado: string | null): 'success' | 'warning' | 'danger' | 'info' =>
    estado === ESTADO_CONFIRMADA ? 'success' : estado === ESTADO_ANULADA ? 'danger' : estado === ESTADO_PENDIENTE ? 'warning' : 'info';

/* ------------------------------------------------------------------
   #99 — Anular compra con autorización
   ------------------------------------------------------------------ */

/** Criterio 2, literal exacto. */
export const CONFIRMAR_ANULACION = '¿Desea anular esta compra?';

/** Criterio 5, literal exacto. */
export const MENSAJE_COMPRA_ANULADA = 'Compra anulada correctamente.';

/** Criterio 4, literal exacto. */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La existencia actual no alcanza para revertir la compra.';

export const MENSAJE_MOTIVO_ANULACION_REQUERIDO = 'Indicá el motivo de la anulación.';
export const MENSAJE_ANULACION_FALLIDA = 'No se pudo anular la compra, intente nuevamente.';

export const CLAVE_ANULAR = 'compras/anular';

/**
 * §2.b — **el motivo va a la bitácora, no a la compra.**
 *
 * `Compras` no tiene columna de motivo (medido), igual que pasó con la entrega autorizada del #77. La
 * petición de `Compras.MotivoAnulacion varchar(300) NULL` está anotada.
 */
export const AVISO_MOTIVO_EN_BITACORA = 'El motivo queda registrado en la bitácora con tu usuario y la fecha.';

/** Lo que se le advierte a quien anula una compra **ya confirmada**: esto mueve inventario. */
export const AVISO_REVIERTE_INVENTARIO =
    'Esta compra está confirmada: al anularla se registra un movimiento de devolución al proveedor y las existencias bajan. El movimiento original no se borra.';

export const LARGO_MOTIVO_ANULACION = 300;

/* ------------------------------------------------------------------
   #100 — Consultar compras
   ------------------------------------------------------------------ */

/** Criterio 5, literal exacto. La pantalla ofrece **Reintentar** al lado. */
export const MENSAJE_COMPRAS_FALLIDAS = 'No se pudieron cargar las compras, intente nuevamente.';

export const TITULO_DETALLE = 'Detalle de la compra';
export const TITULO_LINEAS = 'Productos';
export const TITULO_PAGOS = 'Pagos registrados';
export const MENSAJE_SIN_PAGOS = 'Esta compra no tiene pagos registrados.';

export const ETIQUETA_CON_SALDO = 'Con saldo';

/**
 * §2.b del #100 — **`tieneSaldo` no es «vencida».**
 *
 * Acá es sólo `SaldoPendiente > 0` sobre una compra no anulada, y **lo calcula la base** para que la
 * lista y los filtros usen la misma definición. «Vencida» es el criterio 4 del #96, y ése necesita una
 * columna de vencimiento que el esquema no tiene.
 */
export const AVISO_SALDO_NO_ES_VENCIMIENTO = 'La marca indica que queda saldo por pagar, no que la compra esté vencida.';
