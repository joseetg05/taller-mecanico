import { TipoCliente } from '@/types';

/**
 * Literales del módulo de clientes (#40 a #43), con el mismo criterio que
 * `data/usuarios.ts` y `data/roles.ts`: los criterios piden el texto exacto, y dejarlos
 * sueltos en el JSX hace que la próxima pantalla escriba otra variante.
 *
 * Los que también redacta la API —`apps/api/src/modules/clientes/mensajes.ts` y
 * `sql/procedimientos/clientes.sql`— están copiados palabra por palabra, así que el modo
 * mock y el modo API muestran lo mismo (trampa 4 del contexto).
 *
 * Los dos que **ya existían compartidos** —campos obligatorios y correo inválido— se
 * importan de `data/errores.ts`, adonde la #40 los movió: no se vuelven a redactar acá.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CORREO_INVALIDO } from './errores';

/**
 * Los dos valores del CHECK de la tabla, con la etiqueta acentuada que ve el usuario.
 *
 * El criterio 1 los llama «Físico o Jurídico» —con tilde— y la base sólo acepta
 * `'Fisico'` y `'Juridico'`. Acá viven juntos los dos lados de esa traducción, en un
 * solo lugar: el desplegable muestra `etiqueta` y lo que viaja es `valor`.
 */
export const TIPOS_DE_CLIENTE: { valor: TipoCliente; etiqueta: string }[] = [
    { valor: 'Fisico', etiqueta: 'Físico' },
    { valor: 'Juridico', etiqueta: 'Jurídico' }
];

export const etiquetaDeTipo = (tipo: string): string => TIPOS_DE_CLIENTE.find((item) => item.valor === tipo)?.etiqueta ?? tipo;

/** Criterio 3 de la #40, sin distinguir mayúsculas. El mismo texto que el 50302. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un cliente con esa identificación.';

/** Criterio 5 de la #40: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Cliente creado correctamente.';

/** Criterio 5 de la #40: el fallo del alta, con los datos conservados en el diálogo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo guardar el cliente, intente nuevamente.';

/** El 50303 del procedimiento. */
export const MENSAJE_CLIENTE_INEXISTENTE = 'El cliente no existe.';

/**
 * Criterio 2 de la #41, **literal exacto**. Se pide en los dos sentidos —activar y
 * desactivar—, porque el criterio dice «cuando cambia el estado» y no «cuando lo
 * desactiva»: es distinto del #36, donde sólo la desactivación advertía.
 *
 * La explicación de qué significa desactivar (§2.d del documento: no se borra nada) va
 * como segunda línea del diálogo, aparte, para que este texto quede exacto y quien busque
 * el literal del criterio lo encuentre completo.
 */
export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de este cliente?';

/** La segunda línea del mismo diálogo. No es del criterio: es lo que aclara §2.d. */
export const DETALLE_CAMBIO_DE_ESTADO = 'Desactivar no borra nada: sus vehículos, órdenes y facturas siguen visibles. Sólo deja de ofrecerse para operaciones nuevas.';

/**
 * Criterio 5 de la #41. **No es el literal del alta** (`MENSAJE_ALTA_FALLIDA`): son dos
 * textos y cada criterio pide el suyo. Copiado palabra por palabra de
 * `apps/api/src/modules/clientes/mensajes.ts`.
 */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el cliente, intente nuevamente.';

/** Respaldo del cambio de estado, con el mismo molde que `MENSAJE_ESTADO_FALLIDO` de roles. */
export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado del cliente, intente nuevamente.';

/**
 * Criterio 4 de la #41. Contra la API el texto que se muestra es el que redacta
 * `sp_Clientes_Eliminar`, que además del literal trae **qué** hay asociado; éste es el
 * respaldo y el que usa el mock.
 */
export const MENSAJE_CLIENTE_CON_INFORMACION = 'No se puede eliminar: el cliente tiene información asociada.';

/** Respaldo del borrado cuando el fallo no es el del criterio 4 sino un 5xx o la red. */
export const MENSAJE_BORRADO_FALLIDO = 'No se pudo eliminar el cliente, intente nuevamente.';

/**
 * Criterio 4 de la #42. **No es el mensaje de tabla vacía**: son tres estados distintos que
 * la misma zona de la grilla tiene que distinguir, y en `/usuarios` y `/roles` quedaron
 * confundidos —buscar `zzz` ahí muestra 'No hay usuarios cargados.', que es engañoso—.
 *
 *   sin clientes en la base   → MENSAJE_SIN_CLIENTES
 *   con búsqueda y sin match  → MENSAJE_SIN_COINCIDENCIAS   ← el del criterio
 *   la carga falló            → MENSAJE_CARGA_FALLIDA + reintento
 */
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron clientes con ese criterio.';

/** El primero de los tres estados: la tabla está vacía y no hay búsqueda. */
export const MENSAJE_SIN_CLIENTES = 'No hay clientes cargados.';

/**
 * Criterio 5 de la #42. Va acompañado de un **reintento en la propia grilla** y no de un
 * toast: el toast se va solo y deja la pantalla vacía sin explicación, que es justo el
 * estado que este mensaje viene a evitar. Mismo criterio que `data/usuarios.ts` (#34).
 */
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los clientes, intente nuevamente.';

/** El tercer estado, dentro de la grilla, mientras el mensaje de error está arriba. */
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de clientes.';
