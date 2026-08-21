/**
 * Literales del alta, la edición, el cambio de estado y la consulta de usuarios (#32,
 * #33 y #34), al lado de los de `data/contrasenia.ts` y por la misma razón: los
 * criterios piden el texto exacto, y dejarlos sueltos en el JSX hace que la próxima
 * pantalla escriba otra variante.
 *
 * Los que también redacta la API —`apps/api/src/modules/usuarios/mensajes.ts` y
 * `sql/procedimientos/usuarios.sql`— están copiados palabra por palabra, así que el
 * modo mock y el modo API muestran lo mismo (trampa 4 del contexto).
 */

/**
 * Criterio 2 de la #32: resumen del diálogo cuando falta algún obligatorio.
 *
 * Desde la #40 el texto vive en `data/errores.ts`: lo piden también roles, permisos y
 * clientes. Se sigue exportando desde acá para que el módulo se lea completo.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from './errores';

/** Criterio 3 de la #32: un solo mensaje para el nombre y para el correo repetidos. */
export const MENSAJE_USUARIO_O_CORREO_REPETIDO = 'El usuario o correo ya está registrado.';

/** Criterio 4 de la #32. */
export const MENSAJE_ALTA_EXITOSA = 'Usuario creado correctamente.';

/** Criterio 5 de la #32: cualquier fallo que no sea un mensaje redactado para el usuario. */
export const MENSAJE_GUARDADO_FALLIDO = 'No se pudo guardar el usuario, intente nuevamente.';

/**
 * Criterio 5 de la #33: el fallo de la **edición**, que no es el del alta.
 *
 * Son dos mensajes y no uno —'actualizar' contra 'guardar'— porque cada tiquete pide su
 * literal, y el diálogo es el mismo para las dos operaciones: el respaldo se elige según
 * si se está editando.
 */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el usuario, intente nuevamente.';

/**
 * Criterio 2 de la #33. Un solo texto para activar y para desactivar: el criterio pide
 * un literal, no dos.
 */
export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de este usuario?';

/**
 * Criterio 4 de la #33, el mismo literal que devuelve la API
 * (`apps/api/src/modules/usuarios/mensajes.ts`). Acá lo usa el mock: sin sesión de
 * servidor no hay quién imponga la regla, pero el mock **sí** sabe quién está logueado
 * (`taller.sesion`), así que la replica y el flujo se prueba igual en el modo en el que
 * se desarrolla la pantalla (trampa 4 del contexto).
 */
export const MENSAJE_NO_SOBRE_UNO_MISMO = 'No puede desactivar ni eliminar su propio usuario.';

/**
 * Criterio 5 de la #34: la LECTURA de la lista que falla, que no es ni el guardado del
 * alta ni el de la edición. Son tres literales distintos, uno por operación.
 *
 * Va acompañado de un reintento en la propia grilla y no de un toast: el toast se va en
 * cuatro segundos y deja la pantalla diciendo 'No hay usuarios cargados.', que hace
 * pensar que la base está vacía cuando en realidad no se pudo leer (trampa 5).
 */
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los usuarios, intente nuevamente.';
