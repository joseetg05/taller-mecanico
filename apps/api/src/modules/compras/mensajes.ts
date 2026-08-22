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

/* --- #98: confirmar compra y actualizar inventario --- */

/** Criterio 3 del #98, literal exacto. */
export const MENSAJE_YA_CONFIRMADA = 'La compra ya fue confirmada.';

/** Criterio 4 del #98, literal exacto. */
export const MENSAJE_COMPRA_CONFIRMADA = 'Compra confirmada e inventario actualizado.';

/** Criterio 5 del #98, literal exacto. */
export const MENSAJE_CONFIRMACION_FALLIDA = 'No se pudo confirmar la compra, intente nuevamente.';

export const MENSAJE_FALTA_TIPO_COMPRA = "Falta el tipo de movimiento 'Compra' en el catálogo.";
export const MENSAJE_SIN_LINEAS_QUE_CONFIRMAR = 'La compra no tiene líneas que confirmar.';
export const MENSAJE_SIN_BODEGA = 'Uno de los productos no tiene bodega asignada: indique la bodega de entrada.';

export const ACCION_CONFIRMACION = 'Confirmación de compra';

/* --- #99: anular compra con autorización --- */

/** Criterio 2 del #99, literal exacto de la confirmación. */
export const CONFIRMAR_ANULACION = '¿Desea anular esta compra?';

/** Criterio 5 del #99, literal exacto. */
export const MENSAJE_COMPRA_ANULADA = 'Compra anulada correctamente.';

/** Criterio 4 del #99, literal exacto. Viaja a `_Insertar` como `@MensajeNegativo` (§2.d del #88). */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La existencia actual no alcanza para revertir la compra.';

export const MENSAJE_MOTIVO_ANULACION_REQUERIDO = 'Debe indicar el motivo de la anulación.';
export const MENSAJE_YA_ANULADA = 'La compra ya fue anulada.';
export const MENSAJE_FALTA_TIPO_DEVOLUCION = "Falta el tipo de movimiento 'Devolución a proveedor' en el catálogo.";

/**
 * Criterio 4 — lo que se le dice a quien **no** puede autorizar el negativo.
 *
 * No un 403 pelado: el mensaje tiene que decir **qué falta**. Anular una compra ya consumida necesita
 * dos permisos, `compras/anular` e `inventario/autorizar-negativo`, y eso hay que poder entenderlo.
 */
export const MENSAJE_REQUIERE_AUTORIZACION_NEGATIVO =
    'La existencia actual no alcanza para revertir la compra. Requiere autorización de existencia negativa.';

export const ACCION_ANULACION = 'Anulación de compra';

/** La clave del #93. La comprobación la hace el servicio con la sesión, nunca el cuerpo. */
export const PERMISO_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';
