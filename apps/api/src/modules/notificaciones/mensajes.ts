/** Literales del módulo de notificaciones (#118 al #120). */

export const MODULO_BITACORA = 'Notificaciones';
export const ACCION_BARRIDO = 'Barrido de notificaciones';

export const PERMISO_CONSULTAR = 'inicio/consultar';

export const MENSAJE_NOTIFICACION_INEXISTENTE = 'La notificación indicada no existe.';
export const MENSAJE_TIPO_INEXISTENTE = 'El tipo de notificación indicado no existe.';
export const MENSAJE_SIN_DESTINO = 'Debe indicar el usuario destino o la clave de permiso que decide a quién notificar.';

/**
 * #118, criterio 1 — **«saldos vencidos» no se puede generar.**
 *
 * `Facturas` no tiene fecha de vencimiento ni plazo de crédito. Es la tercera vez que la misma columna
 * hace falta en este bloque (#96, #110, #118). No se inventa un vencimiento a N días de la emisión: el
 * usuario le creería.
 */
export const AVISO_SIN_SALDOS_VENCIDOS =
    'El evento «saldos vencidos» no se genera: las facturas no tienen fecha de vencimiento.';

/** El barrido lo dispara alguien: **no hay programador de tareas en el proyecto.** */
export const AVISO_SIN_PROGRAMADOR =
    'El barrido corre cuando alguien lo dispara: todavía no hay una tarea programada que lo llame sola.';
