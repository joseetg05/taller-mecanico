/** Literales del módulo de diagnósticos (#55 a #59). */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** El 50802. */
export const MENSAJE_DIAGNOSTICO_INEXISTENTE = 'El diagnóstico no existe.';

export const MENSAJE_RECEPCION_INEXISTENTE = 'La recepción no existe.';
export const MENSAJE_EMPLEADO_INVALIDO = 'El mecánico seleccionado no existe o no está activo.';
export const MENSAJE_CATALOGO_INVALIDO = 'El servicio o repuesto seleccionado no existe o está inactivo.';
export const MENSAJE_ESTADO_INVALIDO = 'El estado de diagnóstico seleccionado no existe.';

/** Criterio 5 del #55: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Diagnóstico registrado correctamente.';

/** Criterio 5 del #55: el fallo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo registrar el diagnóstico, intente nuevamente.';

/* --- #56: modificar y cambiar estado --- */

/**
 * Criterio 2 del #56, **literal exacto**. Lo lanza `sp_Diagnosticos_ValidarEditable` con el 50808.
 *
 * Es la primera vez en el proyecto que una edición se rechaza por **la situación del registro** y no
 * por sus datos.
 */
export const MENSAJE_NO_MODIFICABLE = 'No se puede modificar un diagnóstico aprobado o rechazado.';

/** Criterio 4 del #56: el literal del cambio correcto. */
export const MENSAJE_ESTADO_ACTUALIZADO = 'Estado del diagnóstico actualizado.';

/** Criterio 5 del #56: el fallo de la edición. */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el diagnóstico, intente nuevamente.';

/**
 * El módulo y las acciones que se registran en `Bitacoras`.
 *
 * **`Diagnosticos` no tiene columnas de «quién cambió el estado» ni «cuándo»** —`Cotizacion` sí las
 * tiene, así que el esquema lo previó para una y no para la otra— y el criterio 4 del #56 las pide.
 * La bitácora es la salida, y `sp_Diagnosticos_ListarHistorialDeEstados` la lee para que el detalle
 * lo pueda mostrar.
 */
export const MODULO_BITACORA = 'diagnosticos';
export const ACCION_CAMBIO_DE_ESTADO = 'Cambio de estado de diagnóstico';
export const ACCION_MODIFICACION = 'Modificación de diagnóstico';
