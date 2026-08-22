/**
 * Literales y constantes del módulo de compras (#97, y base del #98 al #100).
 *
 * **Rango de códigos: `517xx`** (guía §4.3, T3 de `docs/DUDAS-66-90.md`).
 */

export const MODULO_BITACORA = 'compras';

/* --- Literales exactos de los criterios --- */

/** Criterio 3 del #97. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 5 del #97. */
export const MENSAJE_COMPRA_REGISTRADA = 'Compra registrada correctamente.';

export const MENSAJE_CANTIDAD_O_COSTO_INVALIDO = 'La cantidad debe ser mayor que cero y el costo no puede ser negativo.';
export const MENSAJE_PRODUCTO_INEXISTENTE = 'Alguno de los productos indicados no existe.';
export const MENSAJE_ABONO_INVALIDO = 'El monto abonado debe ser mayor que cero.';

/** §2.b: sin esto, `SaldoPendiente` quedaría negativo y el proveedor figuraría debiéndonos plata. */
export const MENSAJE_ABONO_SUPERA_TOTAL = 'El monto abonado no puede superar el total de la compra.';

export const MENSAJE_MODALIDAD_INVALIDA = 'La modalidad de pago no es válida.';
export const MENSAJE_FORMA_PAGO_REQUERIDA = 'Debe indicar una forma de pago válida.';
export const MENSAJE_FALTA_ESTADO = 'Falta el estado inicial en el catálogo. Aplique sql/procedimientos/compras.sql.';
export const MENSAJE_COMPRA_INEXISTENTE = 'La compra indicada no existe.';
export const MENSAJE_SOLO_PENDIENTE = 'Solo se pueden agregar líneas a una compra pendiente de confirmación.';

/* --- Acciones de bitácora --- */

export const ACCION_ALTA = 'Registro de compra';
export const ACCION_LINEA_AGREGADA = 'Línea agregada a la compra';

/* --- Largos, medidos contra las columnas (§11.7) --- */

export const LARGO_NUM_FACTURA = 30;
export const LARGO_REFERENCIA = 50;

/**
 * Las tres modalidades del criterio 2.
 *
 * **No se guardan**: se derivan del saldo (§2.b). Esta constante existe para validar la entrada, no
 * para persistirla — si se almacenara, el día que alguien registre un abono la etiqueta mentiría.
 */
export const MODALIDADES = ['contado', 'credito', 'parcial'] as const;

export type ModalidadDeCompra = (typeof MODALIDADES)[number];
