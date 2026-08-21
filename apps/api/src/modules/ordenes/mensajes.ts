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

/* --- Líneas de la orden (#68) --- */

/** Criterio 4 del #68, literal exacto. Es un aviso con autorización, no un rechazo definitivo. */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La cantidad supera la existencia disponible.';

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
