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
