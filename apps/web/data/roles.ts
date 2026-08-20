/**
 * Literales del alta, la edición, el cambio de estado y la consulta de roles (#35, #36
 * y #37), con el mismo criterio que `data/usuarios.ts`: los criterios piden el texto
 * exacto, y dejarlos sueltos en el JSX hace que la próxima pantalla escriba otra
 * variante.
 *
 * Los que también redacta la API —`apps/api/src/modules/roles/mensajes.ts` y
 * `sql/procedimientos/roles.sql`— están copiados palabra por palabra, así que el modo
 * mock y el modo API muestran lo mismo (trampa 4 del contexto).
 */

/** Criterio 2 de la #35: nombra el campo, no «los obligatorios». */
export const MENSAJE_NOMBRE_REQUERIDO = 'Debe ingresar el nombre del rol.';

/** Criterio 3 de la #35, sin distinguir mayúsculas. El mismo texto que el 50102. */
export const MENSAJE_NOMBRE_REPETIDO = 'Ya existe un rol con ese nombre.';

/**
 * Criterio 4 de la #35. Es el literal del **alta**: la edición conserva su
 * 'Rol actualizado', igual que se hizo en usuarios, porque la #36 no pide cambiarlo.
 */
export const MENSAJE_ALTA_EXITOSA = 'Rol guardado correctamente.';

/** El 50105 y la validación del diálogo: un rol sin permisos no puede ni entrar. */
export const MENSAJE_SIN_PERMISOS = 'Debe asignar al menos un permiso al rol.';

/** La descripción es obligatoria por el DTO de la API; no la pide ningún criterio. */
export const MENSAJE_DESCRIPCION_REQUERIDA = 'La descripción es obligatoria.';
