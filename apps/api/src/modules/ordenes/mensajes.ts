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

/* --- Estados e historial (#71) --- */

/** Criterio 2 del #71: obligatoria **por criterio, no por columna** (`Observaciones` admite `NULL`). */
export const MENSAJE_OBSERVACION_REQUERIDA = 'Debe indicar una observación para el cambio de estado.';

/** Criterio 5 del #71, literal exacto. */
export const MENSAJE_CAMBIO_ESTADO_FALLIDO = 'No se pudo cambiar el estado de la orden, intente nuevamente.';

export const MENSAJE_TRANSICION_INVALIDA = 'La orden no puede pasar a ese estado desde el actual.';
export const MENSAJE_ESTADO_INEXISTENTE = 'El estado indicado no existe o está inactivo.';

/**
 * §2.d del #71: «permisos especiales» del criterio 3 es **`ordenes/cerrar`**, la clave de supervisión
 * del cierre, que ya existe y ya está asignada a Administrador y Supervisor.
 *
 * No se inventa una clave nueva: el proyecto lleva seis tiquetes agregando claves, y cada una hay que
 * asignarla a un rol o da 403 hasta al administrador.
 */
export const PERMISO_EDITAR_FINALIZADA = 'ordenes/cerrar';

export const MENSAJE_ORDEN_NO_EDITABLE = 'La orden está finalizada: se necesita autorización para modificar sus servicios, repuestos o actividades.';

export const ACCION_CAMBIO_ESTADO = 'Cambio de estado de la orden';
