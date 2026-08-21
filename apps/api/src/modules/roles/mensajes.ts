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

/**
 * El 50101 de los procedimientos: el genérico, para cuando falta más que el nombre.
 * El literal vive en `common/mensajes.ts` desde la #40 — lo comparten cuatro módulos.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** El 50103: es el que produce el 404 del que dependen todas las operaciones del módulo. */
export const MENSAJE_ROL_INEXISTENTE = 'El rol no existe.';

/**
 * Respaldo del 50104 si el procedimiento no devolviera su mensaje. El que se muestra es
 * el del SP, que trae la cantidad: `'No se puede eliminar: hay 2 usuario(s) con este
 * rol.'` (criterio 4 de la #36).
 */
export const MENSAJE_ROL_EN_USO = 'No se puede eliminar: el rol está asignado a uno o más usuarios.';

/** El 50105, y la validación previa del servicio. */
export const MENSAJE_SIN_PERMISOS = 'Debe asignar al menos un permiso al rol.';

/**
 * Criterio 5 de la #36.
 *
 * La regla la impone la API y no sólo la pantalla: `RolesController` no recibía al
 * usuario de la sesión en ninguna operación, así que un `PATCH /api/roles/<mi-rol>` con
 * `{"activo": false}` se ejecutaba, y el efecto es inmediato —
 * `sp_Permisos_ListarPorUsuario` filtra por `Roles.Estado`, así que la petición
 * siguiente responde 401 si ése era el único rol activo del usuario—.
 *
 * Se rechaza desactivar **cualquier** rol propio y no sólo el último que quedaría
 * activo. Lo segundo es más permisivo, pero deja al usuario quitándose accesos de a
 * poco sin darse cuenta y obliga a calcular «qué me quedaría»; el criterio dice «su
 * propio rol» sin excepciones, y es la misma decisión que tomó la #33 para el estado
 * propio de un usuario. Activarlo sí se permite: no deja a nadie afuera.
 */
export const MENSAJE_NO_DESACTIVAR_ROL_PROPIO = 'No puede desactivar su propio rol.';
