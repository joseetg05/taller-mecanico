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

/* --- Consumo de repuestos (#70) --- */

/** Criterio 4 del #70, literal exacto. */
export const MENSAJE_CONSUMO_REGISTRADO = 'Repuestos consumidos correctamente.';

/**
 * Criterio 2 del #70, literal exacto.
 *
 * El procedimiento del inventario lanza el literal del #87 —`'La operación dejaría la existencia en
 * negativo.'`— porque es la vía general y no sabe que la llama una orden. El servicio lo traduce **a
 * este** literal, que es el que el criterio 2 del #70 exige.
 */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La existencia disponible es insuficiente.';

/**
 * §2.c del #70: **la misma clave que el #68**, no una nueva.
 *
 * El #87 §2.c propone `inventario/existencia-negativa` y el #93 (INV-09) define la definitiva. Se usa
 * la del #68 —`inventario/autorizar-negativo`— porque ya está creada y asignada: **dos claves para
 * autorizar lo mismo dejarían la mitad de los roles autorizando y la otra mitad no**. Si el #93 elige
 * otro nombre, es un renombre en un solo lugar.
 */
export const PERMISO_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';

export const MENSAJE_FALTA_TIPO_MOVIMIENTO = 'Falta configurar el catálogo de tipos de movimiento de inventario.';
export const MENSAJE_FALTA_BODEGA = 'Uno de los repuestos no tiene bodega asignada: indique la bodega de salida.';

export const ACCION_CONSUMO = 'Consumo de repuestos de la orden';
