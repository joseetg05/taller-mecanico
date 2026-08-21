/**
 * Literales de error compartidos por las pantallas (#39).
 *
 * Antes cada pantalla escribía el suyo y había tres textos distintos para lo mismo. Van
 * acá por la misma razón que los de `data/roles.ts` desde la #32: un literal que se
 * repite en tres archivos se desincroniza en el cuarto.
 */

/**
 * Texto único del error inesperado (criterio 5 de la #39, RNF-009). Es el mismo literal
 * que devuelve la API en `common/mensajes.ts`: el usuario ve lo mismo sin importar si el
 * fallo lo detectó el servidor o el cliente.
 */
export const MENSAJE_ERROR_INESPERADO = 'Ocurrió un error inesperado, intente nuevamente.';

/**
 * Los dos literales que **ya estaban repetidos** en más de un módulo cuando clientes vino
 * a necesitarlos por tercera vez (#40, §2.c de su documento): estaban en `data/usuarios.ts`,
 * en la pantalla de permisos y sueltos en la validación de usuarios.
 *
 * Van acá y no en `data/clientes.ts` por la misma razón que los de arriba: no son de un
 * módulo. La API hace lo mismo en `apps/api/src/common/mensajes.ts`, con el mismo texto.
 */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 4 de la #40, y el mismo texto que la validación de usuarios ya usaba. */
export const MENSAJE_CORREO_INVALIDO = 'El correo no tiene un formato válido.';
