/**
 * Literales del módulo de vehículos (#44 a #48), con el mismo criterio que
 * `modules/clientes/mensajes.ts`: los textos que pide un criterio no viven sueltos en el
 * `catch` del servicio, porque los mismos los redacta `sql/procedimientos/vehiculos.sql` y
 * los replica el mock del front — tres copias que tienen que decir lo mismo palabra por
 * palabra.
 *
 * Los que ya existían compartidos se importan de `common/mensajes.ts` y no se redactan
 * otra vez acá.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/**
 * Criterio 4 del #44, y **regla de negocio 1**. Lo lanza `sp_Vehiculos_ValidarPlacaYVin`
 * con el código 50402.
 *
 * Un solo mensaje para los dos casos porque es el literal que pide el criterio: no dice
 * *cuál* de los dos está repetido. La base no impone ninguna de las dos unicidades —
 * `Vehiculos` tiene un solo índice, el de la PK—, así que la regla es del procedimiento.
 */
export const MENSAJE_PLACA_O_VIN_REPETIDO = 'Ya existe un vehículo con esa placa o VIN.';

/** El 50403: el que produce el 404 de la edición, el estado y el historial. */
export const MENSAJE_VEHICULO_INEXISTENTE = 'El vehículo no existe.';

/**
 * El 50404. Un vehículo no se registra a un cliente inactivo: es la regla que el #41 dejó
 * escrita en `CONTEXTO-DESARROLLO.md` §4 —un cliente desactivado no se ofrece para
 * operaciones nuevas— aplicada por primera vez.
 */
export const MENSAJE_CLIENTE_INVALIDO = 'El cliente no existe o está inactivo.';

/**
 * El 50405, respaldo. El mensaje que se muestra es el del procedimiento, que dice **cuál**
 * de los cinco catálogos falla —o que el modelo no es de la marca elegida—, porque
 * 'un catálogo es inválido' no le sirve a nadie para arreglarlo.
 */
export const MENSAJE_CATALOGO_INVALIDO = 'Alguno de los catálogos seleccionados no existe o está inactivo.';

/**
 * Criterio 5 del #45. **No es el literal del alta** (#44): son dos textos, uno para
 * 'guardar' y otro para 'actualizar', y el criterio de cada tiquete pide el suyo.
 */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el vehículo, intente nuevamente.';

/**
 * Criterio 4 del #45, y respaldo del 50406 si el procedimiento no devolviera su mensaje. El
 * que se muestra es el del SP, que además del literal trae **qué** hay asociado.
 *
 * El conteo va sobre las **cuatro** tablas que referencian a `Vehiculos` —citas, recepciones,
 * órdenes de trabajo y cotizaciones— y no sobre las dos que nombra el criterio: la llave
 * foránea rechaza el DELETE por cualquiera de las cuatro, así que contar dos dejaría pasar
 * una cita al error crudo 547. Es el mismo hallazgo que el #41 hizo con `Clientes`.
 */
export const MENSAJE_VEHICULO_CON_INFORMACION = 'No se puede eliminar: el vehículo tiene información asociada.';
