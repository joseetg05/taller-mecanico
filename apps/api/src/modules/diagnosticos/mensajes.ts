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
 * **`Diagnosticos` no tiene columnas de «quién cambió el estado» ni «cuándo»** —`Cotizaciones` sí las
 * tiene, así que el esquema lo previó para una y no para la otra— y el criterio 4 del #56 las pide.
 * La bitácora es la salida, y `sp_Diagnosticos_ListarHistorialDeEstados` la lee para que el detalle
 * lo pueda mostrar.
 */
export const MODULO_BITACORA = 'diagnosticos';
export const ACCION_CAMBIO_DE_ESTADO = 'Cambio de estado de diagnóstico';
export const ACCION_MODIFICACION = 'Modificación de diagnóstico';

/* --- #57: aprobar --- */

/** Criterio 3 del #57, **literal exacto**. Lo lanza `sp_Diagnosticos_Aprobar` con el 50809. */
export const MENSAJE_SOLO_FINALIZADO = 'Solo se puede aprobar un diagnóstico finalizado.';

/** Criterio 4 del #57: el literal de la aprobación correcta. */
export const MENSAJE_APROBADO = 'Diagnóstico aprobado correctamente.';

/** Criterio 5 del #57: el fallo, **manteniendo el estado original**. */
export const MENSAJE_APROBACION_FALLIDA = 'No se pudo aprobar el diagnóstico, intente nuevamente.';

/**
 * La acción que se registra en `Bitacoras` al aprobar (criterio 4, AUD-01).
 *
 * **Este registro no es best-effort.** El «usuario, fecha y hora» que el criterio pide **sólo existe
 * ahí** —`Diagnosticos` no tiene esas columnas— así que perderlo dejaría un diagnóstico aprobado sin
 * responsable. Se escribe con `registrarObligatorio` dentro de la misma transacción que el cambio de
 * estado: es la misma decisión que el #29 tomó con el restablecimiento de contraseña.
 */
export const ACCION_APROBACION = 'Aprobación de diagnóstico';

/* --- #58: rechazo del cliente --- */

/** Criterio 4 del #58: el literal del registro correcto. */
export const MENSAJE_RECHAZO_REGISTRADO = 'Rechazo registrado correctamente.';

/** Criterio 5 del #58: el fallo, **manteniendo el estado original**. */
export const MENSAJE_RECHAZO_FALLIDO = 'No se pudo registrar el rechazo, intente nuevamente.';

/**
 * Criterio 3 del #58, **literal exacto**. Lo lanza `sp_Diagnosticos_ValidarCotizable` con el 50811.
 *
 * **La regla no se aplica en el #58**: se aplica en el #60, cuando alguien intenta cotizar. Este
 * módulo la *escribe* como procedimiento para que el #60 la llame y no tenga que redescubrir el
 * texto.
 */
export const MENSAJE_NO_COTIZABLE = 'No se puede cotizar un diagnóstico rechazado.';

/** El 50810: los estados desde los que se puede rechazar (§2.d del #58). */
export const MENSAJE_NO_RECHAZABLE = 'Solo se puede registrar el rechazo de un diagnóstico finalizado o aprobado.';

/**
 * La acción del rechazo en `Bitacoras`. **Tampoco es best-effort**, por lo mismo que la aprobación
 * del #57: el motivo y el «quién» que el criterio 2 pide guardar **sólo existen ahí**.
 */
export const ACCION_RECHAZO = 'Rechazo del cliente';
