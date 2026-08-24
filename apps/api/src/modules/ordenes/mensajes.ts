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
 *
 * `'Cancelada'`, no `'Retirado'`: desde la fase 2 de la alineación con el esquema oficial, es una FK
 * contra `EstadosActividadesOrdenesTrabajo`, que no tiene ese valor — se reusa `Cancelada`.
 */
export const ESTADO_ACTIVIDAD_RETIRADO = 'Cancelada';

export const ACCION_ASIGNACION_MECANICOS = 'Asignación de mecánicos a la orden';
export const ACCION_RETIRO_MECANICO = 'Retiro de un mecánico de la orden';

/* --- Líneas de la orden (#68) --- */

/** Criterio 4 del #68, literal exacto. Es un aviso con autorización, no un rechazo definitivo. */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La cantidad supera la existencia disponible.';

/**
 * Criterio 2 del #70, literal exacto — **y distinto del de arriba a propósito**.
 *
 * Los dos tiquetes hablan de la misma situación con palabras distintas: el #68 avisa al **agregar** una
 * línea por encima de la existencia, y el #70 al **consumirla**. Los dos literales están en sus
 * criterios, así que se conservan los dos; el procedimiento recibe el que corresponde en
 * `@MensajeNegativo` (§2.d del #88).
 */
export const MENSAJE_EXISTENCIA_INSUFICIENTE_CONSUMO = 'La existencia disponible es insuficiente.';

/**
 * §2.d del #68: la clave que autoriza pasarse de la existencia.
 *
 * **No existía en el catálogo** —`inventario` tenía sólo `consultar` y `ajustar`— y se agrega en
 * `config/catalogo-permisos.ts` con el nombre que el **#93 (INV-09) tiene que reusar**.
 *
 * Se mira **del usuario que opera**, no de una bandera del cuerpo: una bandera la manda cualquiera.
 * Es el patrón del descuento sobre el límite del #60.
 */
export const PERMISO_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';

export const MENSAJE_LINEA_INVALIDA = 'La línea indicada no pertenece a esta orden.';
export const MENSAJE_SERVICIO_INVALIDO = 'El servicio seleccionado no existe o está inactivo.';
export const MENSAJE_PRODUCTO_INVALIDO = 'El producto seleccionado no existe o está inactivo.';
export const MENSAJE_CANTIDAD_INVALIDA = 'La cantidad debe ser mayor que cero.';

/** #68: los cuatro estados terminales, por nombre (el criterio no lo pide; ver el procedimiento). */
export const MENSAJE_ORDEN_NO_EDITABLE = 'No se pueden cambiar las líneas de una orden finalizada, facturada, entregada o cancelada.';

/** Criterio 5 del #68, literal exacto. */
export const MENSAJE_ORDEN_ACTUALIZADA = 'Orden actualizada correctamente.';

export const ACCION_LINEA_AGREGADA = 'Línea agregada a la orden';
export const ACCION_LINEA_QUITADA = 'Línea quitada de la orden';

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
 * La fecha de fin al marcar la actividad como terminada.
 *
 * La lista de pendientes del #77 cuenta como abierta la actividad sin `FechaFin`, así que sin esto el
 * mecánico marcaba «Finalizada», la entrega respondía «la orden tiene requisitos pendientes» y la
 * pantalla de entrega no tenía nada que corregir.
 */
export const MENSAJE_FECHA_FIN_REQUERIDA = 'Para marcar la actividad como finalizada debe indicar la fecha de finalización.';

/**
 * §2.c del #69: la clave que **exime** de la regla de pertenencia.
 *
 * El criterio 5 nombra al Mecánico; un Supervisor que corrige las horas de otro no debería quedar
 * bloqueado. `ordenes/aprobar` ya existe y ya está asignada a Administrador y Supervisor, así que no
 * hace falta una clave nueva —que además habría que asignar a mano—.
 */
export const PERMISO_SUPERVISION = 'ordenes/aprobar';

export const ACCION_ACTIVIDAD = 'Registro de actividad en la orden';

/* --- Consumo de repuestos (#70) --- */

/** Criterio 4 del #70, literal exacto. */
export const MENSAJE_CONSUMO_REGISTRADO = 'Repuestos consumidos correctamente.';


export const MENSAJE_FALTA_TIPO_MOVIMIENTO = 'Falta configurar el catálogo de tipos de movimiento de inventario.';
export const MENSAJE_FALTA_BODEGA = 'Uno de los repuestos no tiene bodega asignada: indique la bodega de salida.';

export const ACCION_CONSUMO = 'Consumo de repuestos de la orden';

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


export const ACCION_CAMBIO_ESTADO = 'Cambio de estado de la orden';
