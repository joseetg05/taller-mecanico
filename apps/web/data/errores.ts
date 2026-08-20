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
