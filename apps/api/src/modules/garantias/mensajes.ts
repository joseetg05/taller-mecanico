/** Literales y claves del módulo de garantías (#114 al #117). */

export const MODULO_BITACORA = 'Garantias';
export const ACCION_ALTA = 'Garantía registrada';

export const PERMISO_CONSULTAR = 'garantias/consultar';
export const PERMISO_REGISTRAR = 'garantias/registrar';
export const PERMISO_RESOLVER = 'garantias/resolver';

/** Criterio 3 del #114, literal exacto. */
export const MENSAJE_VENCIMIENTO_ANTERIOR = 'La fecha de vencimiento no puede ser anterior a la de inicio.';

export const MENSAJE_FALTA_FECHA_INICIO = 'Debe indicar la fecha de inicio de la garantía.';
export const MENSAJE_FALTA_DOCUMENTO = 'Debe indicar la orden de trabajo o la venta que cubre la garantía.';
export const MENSAJE_ORDEN_INEXISTENTE = 'La orden de trabajo indicada no existe.';
export const MENSAJE_VENTA_INEXISTENTE = 'La venta indicada no existe.';
export const MENSAJE_COBERTURA_INEXISTENTE = 'El tipo de cobertura indicado no existe.';
export const MENSAJE_GARANTIA_INEXISTENTE = 'La garantía indicada no existe.';
export const MENSAJE_SIN_PLAZO = 'No hay un plazo de garantía configurado: indique la fecha de vencimiento.';
export const MENSAJE_FALTA_ESTADO = 'Falta sembrar los estados de garantía.';

/* --- #116 --- */

export const ACCION_RECLAMO = 'Reclamo de garantía registrado';

/** Criterio 3 del #116, literal exacto. */
export const MENSAJE_SIN_DESCRIPCION = 'Debe describir el problema reportado.';
/** Criterio 2 del #116, literal exacto. **Es una advertencia, no un rechazo definitivo.** */
export const MENSAJE_GARANTIA_VENCIDA = 'La garantía está vencida. ¿Desea registrar el reclamo de todos modos?';

export const MENSAJE_USUARIO_INEXISTENTE = 'El usuario que registra el reclamo no existe.';
export const MENSAJE_FALTA_ESTADO_RECLAMO = 'Falta sembrar los estados de reclamo de garantía.';
