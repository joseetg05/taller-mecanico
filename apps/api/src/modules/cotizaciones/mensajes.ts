/** Literales del módulo de cotizaciones (#60 a #64). */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** El 50902. */
export const MENSAJE_COTIZACION_INEXISTENTE = 'La cotización no existe.';

/** Criterio 4 del #60: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Cotización generada correctamente.';

/** El fallo del alta, con la forma que el proyecto usa desde el #40. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo generar la cotización, intente nuevamente.';

/**
 * Criterio 3 del #60. El texto exacto lo arma `sp_Cotizaciones_Recalcular` con el porcentaje y el
 * límite medidos, porque «supera el límite» sin decir cuánto obliga a adivinar. Este literal es el
 * respaldo por si el procedimiento no lo manda.
 */
export const MENSAJE_DESCUENTO_NO_AUTORIZADO = 'El descuento supera el límite configurado. Requiere autorización de un usuario con el permiso de aplicar descuentos.';

/**
 * El permiso que autoriza el descuento del criterio 3.
 *
 * **Se comprueba sobre el usuario que opera**, no sobre unas credenciales de supervisor que se
 * pidan en el momento. Ver §2.c del documento y `docs/DUDAS-41-65.md`.
 */
export const PERMISO_APLICAR_DESCUENTO = 'cotizaciones/aplicar-descuento';

/** El módulo y las acciones que se registran en `Bitacoras`. */
export const MODULO_BITACORA = 'cotizaciones';
export const ACCION_ALTA = 'Generación de cotización';
