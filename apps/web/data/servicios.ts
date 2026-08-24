/**
 * Reglas y literales del catálogo de servicios (#79).
 *
 * Las mismas reglas que `sql/procedimientos/servicios.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 5 del #79, literal exacto. La base **no impide** el cero ni el negativo. */
export const MENSAJE_PRECIO_INVALIDO = 'El precio debe ser mayor a cero.';

export const MENSAJE_PRECIO_ACTUALIZADO = 'Precio actualizado correctamente.';
export const MENSAJE_PRECIO_FALLIDO = 'No se pudo actualizar el precio, intente nuevamente.';

export const MENSAJE_SERVICIO_INEXISTENTE = 'El servicio indicado no existe.';

export const MENSAJE_SIN_SERVICIOS = 'Todavía no hay servicios en el catálogo.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron servicios con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los servicios, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer el catálogo de servicios.';

/** Criterio 2 del #79: la confirmación **muestra anterior y nuevo**. */
export const CONFIRMAR_CAMBIO_DE_PRECIO = '¿Desea aplicar el cambio de precio?';

/**
 * Criterio 4 del #79, dicho en la pantalla — **y es lo que hace que el cambio no dé miedo.**
 *
 * `ServiciosXOrdenesTrabajo.PrecioUnitario` guarda una **copia** del precio, no una referencia, así que
 * los documentos ya emitidos no se mueven. Decirlo evita la pregunta «¿y esto me cambia el historial?»,
 * que es exactamente la que hay que responder antes de tocar una tarifa.
 */
export const AVISO_DOCUMENTOS_CONSERVAN_PRECIO = 'Los documentos ya emitidos conservan el precio que tenían: el cambio sólo aplica a operaciones nuevas.';

/**
 * §2.b del #79 — **la bitácora es el histórico de precios.**
 *
 * `Servicios.PrecioBase` guarda sólo el precio actual y no hay tabla de histórico, así que el registro
 * del cambio entra en la misma transacción: sin él, el precio anterior se pierde para siempre.
 */
export const AVISO_CAMBIO_EN_BITACORA = 'El cambio queda registrado en la bitácora con el precio anterior, el nuevo, el usuario y la fecha.';

/** El texto de la confirmación del criterio 2, con los dos precios. */
export const detalleDelCambio = (anterior: string, nuevo: string): string => `El precio pasa de ${anterior} a ${nuevo}.`;
