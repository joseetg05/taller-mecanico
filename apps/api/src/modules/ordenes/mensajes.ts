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

/* --- Actividad y horas del empleado (#69) --- */

/** Criterio 2 del #69, literal exacto. */
export const MENSAJE_FECHAS_INVERTIDAS = 'La fecha de finalización no puede ser anterior a la de inicio.';

/** Criterio 3 del #69, literal exacto. */
export const MENSAJE_HORAS_INVALIDAS = 'Las horas trabajadas deben ser mayores a cero.';

/** Criterio 5 del #69, literal exacto. La primera autorización «por pertenencia» del proyecto. */
export const MENSAJE_NO_ASIGNADO = 'No está asignado a esta orden de trabajo.';

/** Criterio 4 del #69, literal exacto. */
export const MENSAJE_ACTIVIDAD_REGISTRADA = 'Actividad registrada correctamente.';

/**
 * §2.d del #69: `EstadoActividad` es `varchar(20)` **sin CHECK y sin catálogo**, así que la lista la
 * sostiene el código. Los tres valores caben en 20 caracteres, que es el tope real de la columna.
 */
export const ESTADOS_DE_ACTIVIDAD = ['Pendiente', 'En proceso', 'Finalizada'] as const;
export const MENSAJE_ESTADO_ACTIVIDAD_INVALIDO = 'El estado de la actividad debe ser Pendiente, En proceso o Finalizada.';

/**
 * §2.c del #69: la clave que **exime** de la regla de pertenencia.
 *
 * El criterio 5 nombra al Mecánico; un Supervisor que corrige las horas de otro no debería quedar
 * bloqueado. `ordenes/aprobar` ya existe y ya está asignada a Administrador y Supervisor, así que no
 * hace falta una clave nueva —que además habría que asignar a mano—.
 */
export const PERMISO_SUPERVISION = 'ordenes/aprobar';

export const ACCION_ACTIVIDAD = 'Registro de actividad en la orden';
