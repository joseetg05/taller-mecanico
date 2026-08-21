/**
 * Literales del módulo de catálogos de vehículos (#48).
 *
 * Los tres primeros los redacta también `sql/procedimientos/catalogos-vehiculos.sql` y los
 * replica el mock del front: tres copias que tienen que decir lo mismo palabra por palabra.
 */

/** Criterio 3, primera mitad. Lo lanza el 50501. */
export const MENSAJE_NOMBRE_REQUERIDO = 'Debe ingresar el nombre.';

/**
 * Criterio 3, segunda mitad. El 50502.
 *
 * En modelos la comparación es **dentro de la marca** (criterio 2): el mismo nombre en otra
 * marca no es un duplicado. El literal es igual en los dos casos porque el criterio pide este
 * texto exacto y no distingue.
 */
export const MENSAJE_NOMBRE_REPETIDO = 'Ya existe un registro con ese nombre.';

/** El 50503: el 404 de la edición, el estado y el borrado. */
export const MENSAJE_REGISTRO_INEXISTENTE = 'El registro no existe.';

/**
 * Criterio 4, y respaldo del 50504. El que se muestra es el del procedimiento, que además del
 * literal trae **qué** hay asociado — y el conteo va sobre las llaves foráneas **medidas**,
 * no sobre las dos que nombra el criterio: `ProductosXVehiculosCompatibles` es el «productos»
 * que menciona, y las marcas además dependen de **sus propios modelos**.
 */
export const MENSAJE_REGISTRO_EN_USO = 'No se puede eliminar: el registro está asociado a información histórica.';

/** El 50505: un modelo no puede colgar de una marca desactivada. */
export const MENSAJE_MARCA_INVALIDA = 'La marca seleccionada no existe o está inactiva.';

/** Cuando la clave de la URL no es una de las cinco. */
export const MENSAJE_CATALOGO_DESCONOCIDO = 'El catálogo solicitado no existe.';
