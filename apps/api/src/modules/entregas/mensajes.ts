/** Literales y códigos del módulo de entregas (#76 y #77). Rango `512xx`. */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** Criterio 2 del #76, literal exacto. **Rechaza**, no advierte: no es la regla del #53. */
export const MENSAJE_KILOMETRAJE_MENOR = 'El kilometraje de salida no puede ser menor al de ingreso.';

/** Criterio 3 del #76, literal exacto. Los dos en el mismo mensaje, como el criterio los nombra. */
export const MENSAJE_FALTAN_CONFIRMACIONES = 'Debe confirmar los trabajos realizados y la aceptación del cliente.';

/** Criterio 4 del #76, literal exacto. */
export const MENSAJE_ENTREGA_REGISTRADA = 'Entrega registrada correctamente.';

/** Criterio 5 del #76, literal exacto. */
export const MENSAJE_ENTREGA_FALLIDA = 'No se pudo registrar la entrega, intente nuevamente.';

export const MENSAJE_ORDEN_INEXISTENTE = 'La orden de trabajo no existe.';

/** §2.e del #76: **no hay índice único** sobre `OrdenTrabajoID`; lo sostiene el procedimiento. */
export const MENSAJE_ENTREGA_DUPLICADA = 'La orden ya tiene una entrega registrada.';

/**
 * §2.a del #76 — **dos de los once datos del criterio 1 no tienen columna.**
 *
 * La **confirmación de trabajos realizados** se trata como condición de la operación y no como dato:
 * si la entrega existe, es porque se confirmó. **No queda registro de quién la confirmó** más allá de
 * la bitácora; si el negocio lo necesita, es una columna (`TrabajosConfirmados bit`).
 *
 * La **garantía de los trabajos** tiene tabla —`Garantias`— pero su alta es el **#114**. Este módulo
 * **muestra** el plazo por omisión y **no registra** la garantía: crearla acá dejaría dos caminos al
 * mismo registro.
 */
export const MODULO_BITACORA = 'entregas';
export const ACCION_ENTREGA = 'Registro de entrega del vehículo';
