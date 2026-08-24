/** Literales y códigos del módulo de servicios (#79). Rango `513xx`. */

/** Criterio 5 del #79, literal exacto. La base **no impide** el cero ni el negativo. */
export const MENSAJE_PRECIO_INVALIDO = 'El precio debe ser mayor a cero.';

export const MENSAJE_SERVICIO_INEXISTENTE = 'El servicio indicado no existe.';

export const MENSAJE_PRECIO_ACTUALIZADO = 'Precio actualizado correctamente.';
export const MENSAJE_PRECIO_FALLIDO = 'No se pudo actualizar el precio, intente nuevamente.';

/**
 * §2.a del #79 — **la clave del precio es distinta de la de modificar.**
 *
 * Es el punto del criterio 1: se puede poder corregir el nombre de un servicio sin poder cambiar su
 * tarifa. Se asigna **sólo a Administrador**.
 *
 * Las claves las crea `sql/procedimientos/servicios.sql`; **coordinar con el #78**, que es el dueño del
 * catálogo.
 */
export const PERMISO_MODIFICAR_PRECIO = 'servicios/modificar-precio';

/**
 * §2.b del #79 — **la bitácora es el histórico de precios.**
 *
 * `Servicios.PrecioBase` guarda sólo el precio actual y **no hay tabla de histórico**, así que acá la
 * bitácora **no es best-effort**: entra en la transacción y si falla se deshace el cambio. Sin ella el
 * precio anterior se pierde para siempre.
 *
 * No hace falta pedir la tabla: `Bitacoras` tiene `ValoresAnteriores` y `ValoresNuevos`.
 */
export const MODULO_BITACORA = 'servicios';
export const ACCION_CAMBIO_PRECIO = 'Modificación del precio de un servicio';
