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

/* --- Autorización con pendientes (#77) --- */

/** Criterio 1 del #77, literal exacto. */
export const MENSAJE_TIENE_PENDIENTES = 'No se puede entregar el vehículo: la orden tiene requisitos pendientes.';

/** Criterio 2 del #77: la etiqueta de la acción, literal exacto. */
export const ACCION_AUTORIZAR = 'Autorizar entrega con pendientes';

/** Criterio 5 del #77, literal exacto. */
export const MENSAJE_ENTREGA_AUTORIZADA = 'Entrega autorizada con pendientes.';

/** Criterio 3 del #77: el motivo es obligatorio. */
export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo de la autorización.';

/**
 * §2.b del #77 — **la clave no existía.**
 *
 * Y **no se reusa `ordenes/cerrar`**: quien puede registrar una entrega normal no es por eso quien puede
 * autorizar la excepción, y si compartieran clave el criterio 2 sería indistinguible del #76.
 *
 * Se asigna sólo a Administrador y Supervisor —la historia dice «Supervisor o Gerente» y el rol Gerente
 * no existe en la semilla—. **El control es por clave, no por nombre de rol**: validar por nombre
 * repetiría el acoplamiento que el #69 dejó anotado.
 */
export const PERMISO_AUTORIZAR_ENTREGA = 'ordenes/autorizar-entrega';

/**
 * §2.c del #77 — **la excepción se guarda sólo en la bitácora.**
 *
 * `EntregasVehiculos` no tiene columna de motivo ni marca de autorización, así que acá la bitácora
 * **no es best-effort**: es *el* registro, entra en la transacción y si falla se deshace todo. Sin
 * registro no hay autorización.
 *
 * El criterio 3 queda cumplido **en lo esencial y no en lo visible**: la bitácora no se consulta desde
 * una pantalla. TODO(#77): cuando existan `AutorizadaConPendientes`, `MotivoAutorizacion`,
 * `UsuarioAutorizaID` y `FechaHoraAutorizacion`, mover el dato y mostrarlo en el detalle.
 */
export const ACCION_AUTORIZACION_BITACORA = 'Autorización de entrega con pendientes';
