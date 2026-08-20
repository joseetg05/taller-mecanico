/**
 * Literales transversales de la API (#39).
 *
 * Están acá y no en el `mensajes.ts` de un módulo porque no son de un módulo: los usa el
 * filtro global de excepciones y el validador de etiquetas, que se aplican a todo.
 */

/**
 * Texto único del error interno (criterio 5 de la #39, RNF-009).
 *
 * Es el literal exacto que pide el criterio, y el front lo repite en
 * `apps/web/data/errores.ts` — el mismo texto en los dos lados, para que el usuario vea
 * lo mismo si el error lo detecta la API o el cliente.
 *
 * Lo que este mensaje reemplaza importa tanto como lo que dice: es lo ÚNICO que sale al
 * cliente cuando algo falla del lado del servidor. Ni el stack, ni el nombre de la tabla,
 * ni el mensaje de SQL Server. El detalle completo queda en el log del servidor, que es
 * lo único que sirve para diagnosticar un 500.
 */
export const MENSAJE_ERROR_INTERNO = 'Ocurrió un error inesperado, intente nuevamente.';
