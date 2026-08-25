/** Literales y códigos del módulo de servicios (#79, #78). Rango `513xx`. */

/** Criterio 5 del #79, literal exacto. La base **no impide** el cero ni el negativo. */
export const MENSAJE_PRECIO_INVALIDO = 'El precio debe ser mayor a cero.';

export const MENSAJE_SERVICIO_INEXISTENTE = 'El servicio indicado no existe.';

export const MENSAJE_PRECIO_ACTUALIZADO = 'Precio actualizado correctamente.';
export const MENSAJE_PRECIO_FALLIDO = 'No se pudo actualizar el precio, intente nuevamente.';

/** Criterios del #78 */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';
export const MENSAJE_CODIGO_DUPLICADO = 'Ya existe un servicio con ese código.';
export const MENSAJE_NOMBRE_DUPLICADO = 'Ya existe un servicio con ese nombre.';
export const MENSAJE_SERVICIO_EN_USO = 'No se puede eliminar: el servicio está asociado a información histórica.';
export const MENSAJE_SERVICIO_CREADO = 'Servicio creado correctamente.';
export const MENSAJE_SERVICIO_ACTUALIZADO = 'Servicio actualizado correctamente.';
export const MENSAJE_SERVICIO_ELIMINADO = 'Servicio eliminado correctamente.';

export const PERMISO_MODIFICAR_PRECIO = 'servicios/modificar-precio';
export const PERMISO_MODIFICAR_SERVICIO = 'servicios/modificar';

export const MODULO_BITACORA = 'servicios';
export const ACCION_CAMBIO_PRECIO = 'Modificación del precio de un servicio';
export const ACCION_CREAR_SERVICIO = 'Creación de servicio en catálogo';
export const ACCION_ACTUALIZAR_SERVICIO = 'Actualización de servicio en catálogo';
export const ACCION_ELIMINAR_SERVICIO = 'Eliminación de servicio del catálogo';