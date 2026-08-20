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
