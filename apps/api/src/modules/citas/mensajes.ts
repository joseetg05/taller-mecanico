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
