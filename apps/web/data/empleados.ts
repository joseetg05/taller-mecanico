/**
 * Reglas y literales del módulo de empleados (#73, #74 y #75).
 *
 * Las mismas reglas que `sql/procedimientos/empleados.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 5 del #73, literal exacto. */
export const MENSAJE_ALTA_EXITOSA = 'Empleado creado correctamente.';
export const MENSAJE_ALTA_FALLIDA = 'No se pudo crear el empleado, intente nuevamente.';

/** Criterio 2 del #73: el literal compartido de todo el proyecto. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 3 del #73, literal exacto. **No hay índice único**: lo sostiene el procedimiento. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un empleado con esa identificación.';

export const MENSAJE_EMPLEADO_INEXISTENTE = 'El empleado no existe.';

/**
 * **El hallazgo del #73 que su documento no anticipaba: `Usuarios.EmpleadoID` es `NOT NULL`.**
 *
 * No existe ningún usuario sin empleado, así que **vincular un usuario al crear el empleado no es
 * representable hoy**: cualquier usuario que se elija ya tiene uno, y vincularlo sería *moverlo* — justo
 * lo que el criterio 4 prohíbe.
 *
 * El campo se conserva **opcional por diseño**, como el #65 hizo con la cotización de la orden: el día
 * que la columna admita nulos, deja de rechazar y no hay nada que reescribir.
 */
export const AVISO_VINCULO_NO_DISPONIBLE =
    'Hoy todo usuario del sistema ya tiene un empleado asociado —la columna Usuarios.EmpleadoID no admite nulos—, así que el vínculo se hace desde la pantalla de usuarios.';

/** Los topes reales de las columnas. Un campo más ancho que su columna da un 500 en vez de un 400. */
export const LARGOS_DE_EMPLEADO = {
    identificacion: 20,
    nombre: 150,
    telefono: 20,
    correo: 100,
    direccion: 200
};

/**
 * Alineación con el esquema oficial del hosting (fase 2): `Puesto` era texto libre y `Especialidad`
 * no existe en el esquema oficial — se eliminó. `Puesto` pasó a ser una FK contra el catálogo real
 * `PuestosEmpleados` (10 puestos sembrados, iguales a los del hosting), así que el formulario ya no
 * necesita sugerir valores: el desplegable **es** el catálogo, cerrado.
 */
export const AVISO_PUESTO_CATALOGO = 'El puesto es un catálogo: elija uno de la lista.';

export const MENSAJE_SIN_EMPLEADOS = 'Todavía no hay empleados registrados.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron empleados con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los empleados, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de empleados.';

/** `EstadoLaboral` es `bit`: dos valores. «Suspendido» es del #74 y necesita otra columna. */
export const ESTADO_LABORAL = { activo: 'Activo', inactivo: 'Inactivo' };

/* --- Edición y estado laboral (#74) --- */

/** Criterio 5 del #74, literal exacto. */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el empleado, intente nuevamente.';
export const MENSAJE_ACTUALIZACION_EXITOSA = 'Empleado actualizado correctamente.';

/** Criterio 2 del #74, literal exacto. */
export const CONFIRMAR_CAMBIO_ESTADO_LABORAL = '¿Desea cambiar el estado laboral de este empleado?';

/** Criterio 4 del #74, literal exacto —los signos de interrogación son parte del texto—. */
export const AVISO_USUARIO_ACTIVO = 'Este empleado tiene un usuario activo. ¿Desea desactivar también su acceso al sistema?';

export const MENSAJE_ACCESO_DESACTIVADO = 'Acceso al sistema desactivado.';
export const MENSAJE_ACCESO_NO_DESACTIVADO = 'No se pudo desactivar el acceso del usuario.';

/**
 * §2.a del #74 — **el criterio 2 pide tres estados y `EstadoLaboral` es un `bit`.**
 *
 * Se ofrecen **dos** y se dice. Lo que no se hizo es mapear «Suspendido» a `0` y mostrarlo como si el
 * sistema lo distinguiera: la asignación a citas y a órdenes rechaza igual a los dos, pero la pantalla
 * estaría mintiendo sobre el dato y un reporte por estado laboral no podría separarlos.
 *
 * **Petición de esquema**: `TINYINT` con catálogo (`1 Activo · 2 Inactivo · 3 Suspendido`).
 */
export const ESTADOS_LABORALES = [
    { etiqueta: 'Activo', valor: true },
    { etiqueta: 'Inactivo', valor: false }
];

export const AVISO_SUSPENDIDO_PENDIENTE = 'El estado «Suspendido» todavía no existe en la base: la columna sólo admite Activo e Inactivo.';

/** Criterio 3 del #74: lo que la desactivación implica, dicho antes de confirmar. */
export const DETALLE_CAMBIO_ESTADO_LABORAL = 'Un empleado inactivo deja de ofrecerse para citas y órdenes nuevas; sus asignaciones anteriores se conservan.';

/* --- Consulta y filtros (#75) --- */

/** Criterio 5 del #75, literal exacto. */
export const MENSAJE_CARGA_EMPLEADOS_FALLIDA = 'No se pudieron cargar los empleados, intente nuevamente.';

/** Criterio 4 del #75: el tag del encabezado, con el molde del #37 y el #52. */
export const ETIQUETA_SOLO_LECTURA = 'Solo lectura';

/**
 * Criterio 3 del #75 — **para qué existe el filtro de mecánicos.**
 *
 * El criterio dice «para ver rápidamente los mecánicos disponibles para asignar». Desde la alineación
 * con el esquema oficial (fase 2), «ser mecánico» se decide por **puesto**, no por «tiene
 * especialidad» (columna eliminada): así lo filtra la agenda de citas (#49) y así lo usa la asignación
 * de la orden (#67).
 */
export const ETIQUETA_SOLO_MECANICOS = 'Solo mecánicos';

export const AVISO_SOLO_MECANICOS = 'Mecánico es quien tiene un puesto de mecánico o técnico: es el mismo criterio que usan la agenda de citas y la asignación de órdenes.';

/**
 * Los tres puestos que cuentan como «mecánico» en toda la aplicación — mismos nombres que siembra
 * `sql/procedimientos/empleados.sql` en `PuestosEmpleados`, iguales a los del esquema oficial.
 */
export const PUESTOS_DE_MECANICO = ['Mecánico general', 'Mecánico especialista', 'Técnico electricista'];

/** Es mecánico quien tiene uno de los tres puestos de mecánico. Ya no se decide por «tiene especialidad». */
export const esMecanico = (empleado: { puesto?: string | null }): boolean =>
    Boolean(empleado.puesto && PUESTOS_DE_MECANICO.includes(empleado.puesto));

/* --- El motivo del cambio de estado laboral (decisión de la ronda de dudas sobre el #74) --- */

/**
 * Las dos situaciones que la columna **no distingue**: `EstadoLaboral` es un `bit`, así que las dos se
 * guardan como inactivo y la diferencia queda en la bitácora.
 */
export const SITUACIONES_LABORALES = [
    { valor: 'Inactivo', etiqueta: 'Inactivo — ya no trabaja en el taller' },
    { valor: 'Suspendido', etiqueta: 'Suspendido — vuelve más adelante' }
];

export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo para desactivar al empleado.';

export const AVISO_SITUACION_EN_BITACORA = 'La base guarda un solo estado inactivo: la situación y el motivo quedan en la bitácora.';
