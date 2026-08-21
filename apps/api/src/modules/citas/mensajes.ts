/**
 * Literales del módulo de citas (#49 a #52). Mismo criterio que los otros módulos: los que
 * pide un criterio no viven sueltos en el `catch`, porque los redacta también
 * `sql/procedimientos/citas.sql` y los replica el mock.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** El 50602: el 404 de la edición, el estado y la agenda. */
export const MENSAJE_CITA_INEXISTENTE = 'La cita no existe.';

/** El 50603. La regla del #41: nada inactivo se ofrece para operaciones nuevas. */
export const MENSAJE_CLIENTE_INVALIDO = 'El cliente no existe o está inactivo.';

/**
 * El 50604, respaldo. El procedimiento distingue dos casos con el mismo código —el vehículo
 * no existe, o **no es del cliente elegido**— porque el segundo es la regla de negocio 2 y
 * ninguna llave foránea la impone.
 */
export const MENSAJE_VEHICULO_INVALIDO = 'El vehículo no existe, está inactivo o no pertenece al cliente elegido.';

export const MENSAJE_SERVICIO_INVALIDO = 'El servicio seleccionado no existe o está inactivo.';
export const MENSAJE_EMPLEADO_INVALIDO = 'El empleado asignado no existe o no está activo.';
export const MENSAJE_ESTADO_INVALIDO = 'El estado de cita seleccionado no existe.';

/* --- #50: estados de la cita --- */

/**
 * Criterio 4 del #50, **literal exacto**. Lo lanza `sp_Citas_ValidarTransicion` con el 50609
 * para el caso que el criterio nombra; las otras transiciones inválidas usan el mismo código
 * con un texto que dice cuál se intentó.
 */
export const MENSAJE_NO_REPROGRAMABLE = 'No se puede reprogramar una cita atendida o cancelada.';

/** Criterio 5 del #50: el literal del cambio correcto. */
export const MENSAJE_ESTADO_ACTUALIZADO = 'Estado de la cita actualizado.';

/**
 * Criterio 2 del **#51**, **literal exacto**. Lo lanza `sp_Citas_ValidarDisponibilidad` con el
 * 50608, seguido del detalle de con cuál cita choca — el criterio pide ese texto, así que el
 * detalle va **además** y no en lugar de.
 *
 * Éste es el respaldo; el que se muestra es el del procedimiento, que trae el detalle.
 */
export const MENSAJE_MECANICO_OCUPADO = 'El mecánico ya tiene una cita asignada en ese horario.';

/** El 50609, respaldo. El que se muestra es el del procedimiento, que dice qué transición se intentó. */
export const MENSAJE_TRANSICION_INVALIDA = 'El cambio de estado solicitado no está permitido.';

/**
 * El módulo que se registra en `Bitacoras`, y las dos acciones del #50.
 *
 * El motivo de la cancelación se guarda en dos lados a propósito (§2.b): en `Observaciones`
 * para que se vea en el detalle, y acá para que quede auditado con usuario, fecha e IP.
 * `Citas` no tiene columna de motivo y el DDL no es nuestro.
 */
export const MODULO_BITACORA = 'citas';
export const ACCION_CAMBIO_DE_ESTADO = 'Cambio de estado de cita';
export const ACCION_CANCELACION = 'Cancelación de cita';
export const ACCION_REPROGRAMACION = 'Reprogramación de cita';
