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

/** #134, TRV-02, criterios 3 y 4: el descuento superó el límite y se autorizó con el permiso. */
export const ACCION_DESCUENTO_AUTORIZADO = 'Descuento autorizado sobre el límite';

/* --- #61: modificar y enviar --- */

/**
 * Criterio 4 del #61, **literal exacto**. Lo lanza `sp_Cotizaciones_ValidarEditable` con el 50903.
 *
 * El mismo procedimiento usa el 50903 con otro texto cuando la cotización está **vencida**: vencida
 * no es «resuelta», así que no le corresponde este literal.
 */
export const MENSAJE_NO_MODIFICABLE = 'No se puede modificar una cotización ya resuelta.';

/** El fallo de la edición. */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar la cotización, intente nuevamente.';

/** Criterio 3 del #61: el literal del envío correcto. */
export const MENSAJE_ENVIADA = 'Cotización enviada al cliente.';

/** Criterio 5 del #61: el fallo del envío, **manteniendo el estado anterior**. */
export const MENSAJE_ENVIO_FALLIDO = 'No se pudo enviar la cotización, intente nuevamente.';

export const ACCION_MODIFICACION = 'Modificación de cotización';

/**
 * La acción del envío en `Bitacoras`.
 *
 * **No es best-effort.** `Cotizaciones` **no tiene columna `FechaEnvio`** —tiene `FechaEmision`,
 * `FechaVencimiento` y `FechaResolucion`—, así que la fecha que el criterio 3 pide registrar **sólo
 * existe acá**. Se escribe con `registrarObligatorio` dentro de la misma transacción que el cambio
 * de estado: es la misma decisión que el #57 con la aprobación del diagnóstico.
 *
 * Y **«enviar» no manda un correo**: el criterio pide registrar la fecha, cambiar el estado y
 * mostrar un mensaje. Un servicio de correo es una integración que nadie pidió.
 */
export const ACCION_ENVIO = 'Envío de cotización al cliente';

/* --- #62: resolver (aprobar total, parcial o rechazar) --- */

export const MENSAJE_TIPO_INVALIDO = 'El tipo de resolución debe ser total, parcial o rechazo.';

/** Criterio 3 del #62. Lo lanza el procedimiento con el 50901. */
export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo del rechazo.';

/** Criterio 5 del #62: los dos literales del caso feliz. */
export const MENSAJE_APROBADA = 'Cotización aprobada correctamente.';
export const MENSAJE_RECHAZADA = 'Cotización rechazada correctamente.';

export const MENSAJE_RESOLUCION_FALLIDA = 'No se pudo registrar la resolución, intente nuevamente.';

/**
 * Criterio 4 del #62, **literal exacto** — con el signo de pregunta incluido, porque es una pregunta.
 * Lo lanza `sp_Cotizaciones_RegistrarResolucion` con el 50907 cuando falta la confirmación.
 *
 * **No es un error de validación**: es la advertencia que el criterio pide, viajando por el único
 * canal que la API tiene para negarse a seguir sin confirmación.
 */
export const MENSAJE_VENCIDA = 'La cotización está vencida. ¿Desea registrar la resolución de todos modos?';

/**
 * La acción de la resolución en `Bitacoras` (criterio 5, AUD-01).
 *
 * **Acá la bitácora es auditoría además del dato, no en lugar del dato**: `Cotizaciones` tiene
 * `UsuarioResuelveID` y `FechaResolucion`, así que el criterio 2 se cumple en la tabla. Es lo
 * contrario del #57, donde `Diagnosticos` no tenía esas columnas y la bitácora era el único lugar
 * donde el «quién y cuándo» existía — una inconsistencia del esquema, no una decisión nuestra.
 *
 * Por eso este registro **sí es best-effort**: perderlo no deja la resolución sin responsable.
 */
export const ACCION_RESOLUCION = 'Resolución de cotización';

/* --- #63: convertir en orden de trabajo --- */

/** Criterio 3 del #63, **literal exacto**. Lo lanza el procedimiento con el 50908. */
export const MENSAJE_SOLO_APROBADA = 'Solo se puede convertir una cotización aprobada.';

/**
 * Criterio 4 del #63, **literal exacto**. Lo lanza el procedimiento con el 50909 **agregándole el
 * código de la orden existente**, porque el criterio pide «ofrecer abrirla» y sin ese dato la
 * pantalla tendría que hacer una segunda consulta para poder armar el enlace.
 */
export const MENSAJE_YA_TIENE_ORDEN = 'Esta cotización ya tiene una orden de trabajo asociada.';

/** Criterio 5 del #63: el literal del caso feliz. */
export const MENSAJE_ORDEN_GENERADA = 'Orden de trabajo generada correctamente.';

export const MENSAJE_CONVERSION_FALLIDA = 'No se pudo generar la orden de trabajo, intente nuevamente.';

export const ACCION_CONVERSION = 'Conversión de cotización en orden de trabajo';
