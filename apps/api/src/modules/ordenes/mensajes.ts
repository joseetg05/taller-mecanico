/** Literales del módulo de órdenes de trabajo (#65 y #63). */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** Criterio 5 del #65: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Orden de trabajo creada correctamente.';

/** Criterio 5 del #65: el fallo, **conservando los datos** del formulario. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo crear la orden, intente nuevamente.';

export const MENSAJE_ORDEN_INEXISTENTE = 'La orden de trabajo no existe.';

export const MENSAJE_VEHICULO_INVALIDO = 'El vehículo seleccionado no existe o está inactivo.';

/** §2.f: los tres valores exactos del CHECK, con mayúscula inicial y sin acentos. */
export const PRIORIDADES = ['Baja', 'Media', 'Alta'] as const;
export const MENSAJE_PRIORIDAD_INVALIDA = 'La prioridad debe ser Baja, Media o Alta.';

/**
 * §2.a — **el hallazgo del tiquete.**
 *
 * `OrdenesTrabajo.CotizacionID` es `NOT NULL`, así que el flujo «Nueva orden sin cotización» que el
 * criterio 1 describe **no es representable hoy**. El parámetro es opcional en todo el camino —DTO,
 * servicio, procedimiento, front— y el `INSERT` la exige **sólo porque la columna lo exige**.
 *
 * El mensaje dice eso mismo, para que nadie crea que es una regla de negocio que decidimos nosotros.
 * Hay que pedirle al dueño del esquema que la columna sea nullable.
 */
export const MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA =
    'Hoy toda orden de trabajo debe partir de una cotización: la columna OrdenesTrabajo.CotizacionID no admite nulos. Genere la cotización primero.';

export const MENSAJE_COTIZACION_INVALIDA = 'La cotización indicada no existe.';

/** El estado inicial del criterio 4. */
export const ESTADO_INICIAL = 'Registrada';

export const MODULO_BITACORA = 'ordenes';
export const ACCION_ALTA = 'Creación de orden de trabajo';

/**
 * Criterio 3 del #66, literal exacto.
 *
 * El estado que el criterio nombra **no existía** y ninguna transición llegaba a él (§2.a del #66):
 * se aprueba desde `'Registrada'` o desde `'Pendiente de aprobación'`, y este literal responde para
 * todos los demás estados —incluida la segunda aprobación de la misma orden—.
 */
export const MENSAJE_ESTADO_NO_APROBABLE = 'Solo se puede aprobar una orden pendiente de aprobación.';

/** El estado al que lleva la aprobación (criterio 4 del #66). */
export const ESTADO_APROBADA = 'Aprobada';

export const ACCION_APROBACION = 'Aprobación de orden de trabajo';

/* --- Mecánicos de la orden (#67) --- */

/** Criterio 2 del #67, literal exacto. §2.b: `EstadoLaboral` es `bit`, así que «suspendido» cae acá. */
export const MENSAJE_EMPLEADO_INACTIVO = 'No se puede asignar un empleado inactivo.';

export const MENSAJE_EMPLEADO_INEXISTENTE = 'El empleado indicado no existe.';

/** Criterio 3 del #67, literal exacto. Viaja como 409 y la pantalla lo usa para pedir confirmación. */
export const MENSAJE_MECANICO_CON_ACTIVIDAD = 'Este mecánico ya registró actividad. ¿Desea quitarlo de todos modos?';

export const MENSAJE_MECANICO_NO_ASIGNADO = 'El mecánico no está asignado a esta orden.';

/** Criterio 4 del #67: los cuatro estados finales, validados **por nombre** (§2.d). */
export const MENSAJE_ORDEN_NO_ASIGNABLE = 'No se pueden cambiar las asignaciones de una orden finalizada, facturada, entregada o cancelada.';

/** Criterio 5 del #67, literal exacto. */
export const MENSAJE_MECANICOS_ASIGNADOS = 'Mecánicos asignados correctamente.';

/**
 * §2.c del #67: la asignación con actividad **no se borra**, se marca. El #69 y el #72 tienen que
 * excluir las retiradas al listar y **sumarlas al calcular costos**.
 */
export const ESTADO_ACTIVIDAD_RETIRADO = 'Retirado';

export const ACCION_ASIGNACION_MECANICOS = 'Asignación de mecánicos a la orden';
export const ACCION_RETIRO_MECANICO = 'Retiro de un mecánico de la orden';
