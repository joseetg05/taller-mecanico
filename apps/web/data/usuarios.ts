/**
 * Literales del alta y la edición de usuarios (#32), al lado de los de
 * `data/contrasenia.ts` y por la misma razón: los criterios piden el texto exacto, y
 * dejarlos sueltos en el JSX hace que la próxima pantalla escriba otra variante.
 *
 * Los tres primeros los redacta también la API —`apps/api/src/modules/usuarios/mensajes.ts`
 * y `sql/procedimientos/usuarios.sql`—, así que el modo mock y el modo API muestran lo
 * mismo (trampa 4 del contexto).
 */

/** Criterio 2 de la #32: resumen del diálogo cuando falta algún obligatorio. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 3 de la #32: un solo mensaje para el nombre y para el correo repetidos. */
export const MENSAJE_USUARIO_O_CORREO_REPETIDO = 'El usuario o correo ya está registrado.';

/** Criterio 4 de la #32. */
export const MENSAJE_ALTA_EXITOSA = 'Usuario creado correctamente.';

/** Criterio 5 de la #32: cualquier fallo que no sea un mensaje redactado para el usuario. */
export const MENSAJE_GUARDADO_FALLIDO = 'No se pudo guardar el usuario, intente nuevamente.';
