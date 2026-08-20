/**
 * Literales del módulo de clientes (#40 a #43), con el mismo criterio que
 * `modules/usuarios/mensajes.ts` y `modules/roles/mensajes.ts`: los textos que pide un
 * criterio no viven sueltos en el `catch` del servicio, porque los mismos los redacta
 * `sql/procedimientos/clientes.sql` y los replica el mock del front
 * (`apps/web/data/clientes.ts`) — tres copias que tienen que decir lo mismo palabra por
 * palabra.
 *
 * Los que **ya existían en otro módulo** no se redactan otra vez acá: se importan de
 * `common/mensajes.ts`, adonde la #40 los movió (§2.c de su documento). Que dos módulos
 * digan lo mismo con distinto texto es lo que estos tiquetes vienen corrigiendo desde la
 * #32, y el módulo nuevo es justamente el que tenía la tentación de duplicarlos.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CORREO_INVALIDO } from '../../common/mensajes';

/** Criterio 3 de la #40. Lo lanza `sp_Clientes_Insertar` con el código 50302. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un cliente con esa identificación.';

/**
 * El 50304. `TipoCliente` tiene un CHECK con `'Fisico'` y `'Juridico'` **sin tilde**, y
 * el DTO ya rechaza cualquier otro valor con `@IsIn`: este texto es el del procedimiento,
 * que es la última palabra si alguien ejecuta el SP desde SQL.
 */
export const MENSAJE_TIPO_INVALIDO = 'El tipo de cliente debe ser Físico o Jurídico.';

/** El 50303: el que produce el 404 del que dependen la edición, el estado y el historial. */
export const MENSAJE_CLIENTE_INEXISTENTE = 'El cliente no existe.';
