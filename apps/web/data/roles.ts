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

/**
 * Criterio 2 de la #36. Es largo y dice algo importante —lo que les pasa a los usuarios
 * que tengan el rol—, así que va completo y sólo al **desactivar**: activar no necesita
 * advertencia.
 */
export const CONFIRMAR_DESACTIVACION = '¿Desea desactivar este rol? Los usuarios que lo tengan perderán esos permisos.';

/**
 * Criterio 5 de la #36, el mismo literal que devuelve la API
 * (`apps/api/src/modules/roles/mensajes.ts`). Acá lo usa el mock: sin sesión de servidor
 * no hay quién imponga la regla, pero el mock sí sabe quién está logueado
 * (`taller.sesion`), así que la replica y el flujo se prueba igual sin base.
 */
export const MENSAJE_NO_DESACTIVAR_ROL_PROPIO = 'No puede desactivar su propio rol.';

/**
 * Criterio 4 de la #36 en el mock. Contra la API el texto lo redacta
 * `sp_Roles_Eliminar`, que ya cuenta los usuarios para decidir el rechazo.
 */
export const mensajeRolEnUso = (usuarios: number): string => `No se puede eliminar: hay ${usuarios} usuario(s) con este rol.`;

/** El fallo del cambio de estado que no trae un mensaje redactado para el usuario. */
export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado del rol, intente nuevamente.';

/** El fallo del borrado que no trae un mensaje redactado para el usuario. */
export const MENSAJE_BORRADO_FALLIDO = 'No se pudo eliminar el rol, intente nuevamente.';

/**
 * Criterio 5 de la #37: la LECTURA de la lista que falla, que no es ni el guardado ni el
 * borrado. Va acompañado de un reintento en la propia grilla y no de un toast: el toast
 * se va en cuatro segundos y deja la pantalla diciendo 'No hay roles cargados.', que hace
 * pensar que la base está vacía cuando en realidad no se pudo leer.
 */
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los roles, intente nuevamente.';
