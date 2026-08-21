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

/**
 * Los dos literales que **ya existían repetidos** en más de un módulo cuando el módulo
 * de clientes vino a necesitarlos por tercera vez (#40, §2.c de su documento).
 *
 * Estaban escritos en `modules/usuarios/mensajes.ts`, en `modules/roles/mensajes.ts`, en
 * el DTO de permisos y en el de usuarios: cuatro copias del mismo texto, que es
 * exactamente lo que estos tiquetes vienen corrigiendo desde la #32. Cada módulo los
 * importa de acá en vez de volver a redactarlos, y el front hace lo mismo en
 * `apps/web/data/errores.ts`.
 *
 * Están en `common/` y no en el módulo que los estrenó porque no son de ningún módulo:
 * los pide el criterio 2 de la #32, el de la #35, el de la #40 y los que vengan.
 */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 4 de la #40, y el mismo texto que el DTO de usuarios ya usaba desde la #32. */
export const MENSAJE_CORREO_INVALIDO = 'El correo no tiene un formato válido.';
