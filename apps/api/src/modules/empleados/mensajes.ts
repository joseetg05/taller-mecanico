/** Literales y códigos del módulo de empleados (#73, #74 y #75). */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** Criterio 3 del #73, literal exacto. **No hay índice único**: lo sostiene el procedimiento. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un empleado con esa identificación.';

/** Criterio 5 del #73, literal exacto. */
export const MENSAJE_ALTA_EXITOSA = 'Empleado creado correctamente.';
export const MENSAJE_ALTA_FALLIDA = 'No se pudo crear el empleado, intente nuevamente.';

export const MENSAJE_EMPLEADO_INEXISTENTE = 'El empleado no existe.';

export const MENSAJE_USUARIO_INEXISTENTE = 'El usuario indicado no existe.';

/*
 * Revisión general en vivo posterior al bloque #121-#136: `sp_Empleados_Insertar`/`_Actualizar` ya
 * lanzaban 51106/51107/51108/51109 (puesto, fecha, tipo de identificación, teléfono-o-correo), pero
 * `traducir()` nunca los mapeaba — llegaban como 500 crudo en vez de 400. Ver
 * `docs/REVISION-GENERAL-HALLAZGOS.md`.
 */
export const MENSAJE_PUESTO_INEXISTENTE = 'El puesto indicado no existe.';
export const MENSAJE_FECHA_CONTRATACION_FUTURA = 'La fecha de contratación no puede ser futura.';
export const MENSAJE_TIPO_IDENTIFICACION_INEXISTENTE = 'El tipo de identificación indicado no existe.';
export const MENSAJE_TELEFONO_O_CORREO_REQUERIDO = 'Debe indicar al menos un teléfono o un correo.';

/**
 * §2.a del #73 — **el criterio 4, al derecho.**
 *
 * El criterio dice «un usuario no puede estar vinculado a dos empleados», y eso es **imposible por
 * construcción**: `Usuarios` tiene una sola columna `EmpleadoID`. Lo que sí puede pasar, y es lo que
 * este mensaje reporta, es **dos usuarios apuntando al mismo empleado** — porque esa columna **no tiene
 * índice único**. Pedido anotado.
 */
export const MENSAJE_USUARIO_YA_VINCULADO = 'El usuario indicado ya está vinculado a otro empleado.';

/**
 * **El hallazgo que el documento del #73 no anticipaba: `Usuarios.EmpleadoID` es `NOT NULL`.**
 *
 * No existe ningún usuario sin empleado, así que **el flujo «vincular un usuario al crear el empleado»
 * no es representable hoy**: cualquier usuario que llegue ya tiene uno, y vincularlo sería *moverlo* —
 * justo lo que el criterio 4 prohíbe—.
 *
 * El parámetro se conserva **opcional por diseño**, como el #65 hizo con `CotizacionID`: el día que la
 * columna admita nulos, la validación empieza a pasar sola y no hay nada que reescribir.
 */
export const MENSAJE_VINCULO_NO_REPRESENTABLE =
    'El usuario indicado ya está vinculado a otro empleado. Hoy la columna Usuarios.EmpleadoID no admite nulos, así que todo usuario tiene empleado: cree el empleado sin usuario y vincúlelo desde la pantalla de usuarios.';

/**
 * §2.d del #73: `Puesto` y `Especialidad` son **texto libre sin catálogo**, y hoy «es mecánico»
 * significa «tiene especialidad y está activo» —así lo filtra `sp_Citas_ListarCatalogos` (#49) y así lo
 * usa el #67—. Este módulo **no cambia esa convención**.
 */
export const LARGO_PUESTO = 50;
export const LARGO_ESPECIALIDAD = 100;

export const MODULO_BITACORA = 'empleados';
export const ACCION_ALTA = 'Creación de empleado';

/* --- Edición y estado laboral (#74) --- */

/** Criterio 5 del #74, literal exacto. */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el empleado, intente nuevamente.';
export const MENSAJE_ACTUALIZACION_EXITOSA = 'Empleado actualizado correctamente.';

/** Criterio 2 del #74, literal exacto de la confirmación. */
export const CONFIRMAR_CAMBIO_ESTADO_LABORAL = '¿Desea cambiar el estado laboral de este empleado?';

/** Criterio 4 del #74, literal exacto. Es un **aviso con acción opcional**, no una validación. */
export const AVISO_USUARIO_ACTIVO = 'Este empleado tiene un usuario activo. ¿Desea desactivar también su acceso al sistema?';

/**
 * §2.a del #74 — **el criterio 2 pide tres estados y `EstadoLaboral` es un `bit`.**
 *
 * Se implementan **dos** y se dice: el sistema **no promete** distinguir «Suspendido». Lo que no se hizo
 * es mapearlo a `0` y mostrarlo como si existiera —el #67 rechaza igual a los dos, pero la pantalla
 * estaría mintiendo sobre el dato y un reporte por estado laboral no podría separarlos—.
 *
 * **Petición de esquema, y este es el tiquete que la necesita**: `TINYINT` con catálogo
 * (`1 Activo · 2 Inactivo · 3 Suspendido`) o FK a una tabla de estados laborales.
 */
export const ESTADOS_LABORALES_DISPONIBLES = ['Activo', 'Inactivo'] as const;
export const ESTADO_LABORAL_PENDIENTE = 'Suspendido';

export const ACCION_ACTUALIZACION = 'Modificación de empleado';
export const ACCION_CAMBIO_ESTADO_LABORAL = 'Cambio de estado laboral';

/* --- El motivo del cambio de estado laboral (decisión de la ronda de dudas sobre el #74) --- */

/**
 * Las dos situaciones que la columna **no distingue**.
 *
 * `Empleados.EstadoLaboral` es un `bit`, así que las dos se guardan como `0`. La distinción vive en la
 * bitácora, que es lo único que después permite separar a quien se fue de quien está suspendido.
 */
export const SITUACIONES_LABORALES = ['Inactivo', 'Suspendido'];

export const MENSAJE_SITUACION_INVALIDA = 'La situación debe ser Inactivo o Suspendido.';

export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo para desactivar al empleado.';

export const MENSAJE_MOTIVO_LARGO = 'El motivo no puede pasar de 300 caracteres.';
