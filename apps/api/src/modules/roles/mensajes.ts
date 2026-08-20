/**
 * Literales del módulo de roles (#35, #36 y #37), con el mismo criterio que
 * `apps/api/src/modules/usuarios/mensajes.ts`: los textos que pide un criterio no viven
 * sueltos en el `catch` del servicio, porque los mismos los redacta
 * `sql/procedimientos/roles.sql` y los replica el mock del front
 * (`apps/web/data/roles.ts`) — tres copias que tienen que decir lo mismo palabra por
 * palabra.
 */

/**
 * Criterio 2 de la #35: nombra el campo, no «los obligatorios». Lo usa el DTO; el
 * `50101` de los procedimientos sigue siendo el mensaje genérico, que cubre el resto.
 */
export const MENSAJE_NOMBRE_REQUERIDO = 'Debe ingresar el nombre del rol.';

/** Criterio 3 de la #35. Lo lanza `sp_Roles_Insertar` con el código 50102. */
export const MENSAJE_NOMBRE_REPETIDO = 'Ya existe un rol con ese nombre.';

/** El 50101 de los procedimientos: el genérico, para cuando falta más que el nombre. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** El 50103: es el que produce el 404 del que dependen todas las operaciones del módulo. */
export const MENSAJE_ROL_INEXISTENTE = 'El rol no existe.';

/** El 50105, y la validación previa del servicio. */
export const MENSAJE_SIN_PERMISOS = 'Debe asignar al menos un permiso al rol.';
