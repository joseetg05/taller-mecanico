/** Literales del módulo de recepciones (#53 y #54). */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** El 50702. */
export const MENSAJE_RECEPCION_INEXISTENTE = 'La recepción no existe.';

export const MENSAJE_CLIENTE_INVALIDO = 'El cliente no existe o está inactivo.';

/**
 * El 50704, respaldo. El procedimiento distingue dos casos con el mismo código —el vehículo no
 * existe, o **no es del cliente elegido**— porque el segundo es una regla que ninguna llave
 * foránea impone. Tercera vez que aparece el patrón (#44, #49, #53).
 */
export const MENSAJE_VEHICULO_INVALIDO = 'El vehículo no existe, está inactivo o no pertenece al cliente elegido.';

export const MENSAJE_EMPLEADO_INVALIDO = 'La persona que recibe no existe o no está activa.';

/**
 * Criterio 4, **literal exacto**. Lo lanza `sp_Recepciones_Insertar` con el 50706, seguido del
 * kilometraje que encontró — el criterio pide este texto, así que el detalle va además.
 *
 * **Es una advertencia, no un rechazo definitivo**: el mismo alta con
 * `kilometrajeConfirmado: true` pasa. Por eso el código HTTP es 409 y no 400: no es un dato mal
 * formado, es un conflicto con el estado que el usuario puede aceptar.
 */
export const MENSAJE_KILOMETRAJE_MENOR = 'El kilometraje es menor al último registrado. ¿Desea continuar?';

/** Criterio 5: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Recepción registrada correctamente.';

/** Criterio 5: el fallo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo registrar la recepción, intente nuevamente.';

/* --- #54: fotografías --- */

/** El 50707. */
export const MENSAJE_FOTO_INEXISTENTE = 'La fotografía no existe.';

/**
 * Criterio 2 del #54, **literal exacto**. El mismo texto en el navegador y en la API: el navegador
 * avisa antes de subir 20 MB al vacío, y la API es la que no se puede evadir.
 *
 * Vive también en `fotos.almacen.ts`, que es quien lo lanza: la validación del tipo real necesita
 * los bytes del archivo y no puede estar en un DTO.
 */
export { MENSAJE_ARCHIVO_INVALIDO } from './fotos.almacen';

/** Criterio 5 del #54: el fallo de la subida, **sin perder las ya cargadas**. */
export const MENSAJE_SUBIDA_FALLIDA = 'No se pudo subir la fotografía, intente nuevamente.';
