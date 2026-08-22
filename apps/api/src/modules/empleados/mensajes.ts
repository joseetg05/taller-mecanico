/** Literales y códigos del módulo de empleados (#73, #74 y #75). */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/** Criterio 3 del #73, literal exacto. **No hay índice único**: lo sostiene el procedimiento. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un empleado con esa identificación.';

/** Criterio 5 del #73, literal exacto. */
export const MENSAJE_ALTA_EXITOSA = 'Empleado creado correctamente.';
export const MENSAJE_ALTA_FALLIDA = 'No se pudo crear el empleado, intente nuevamente.';

export const MENSAJE_EMPLEADO_INEXISTENTE = 'El empleado no existe.';

export const MENSAJE_USUARIO_INEXISTENTE = 'El usuario indicado no existe.';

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
