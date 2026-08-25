/**
 * Literales y constantes del módulo de proveedores (#94, y base del #95).
 *
 * **Rango de códigos: `516xx`** (guía §4.3, T3 de `docs/DUDAS-66-90.md`).
 */

export const MODULO_BITACORA = 'proveedores';

/* --- Literales exactos de los criterios --- */

/** Criterio 2 del #94. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 3 del #94. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un proveedor con esa identificación.';

/** Criterio 5 del #94. **Hoy no se puede disparar**: `Compras` está vacía hasta el #97. */
export const MENSAJE_TIENE_COMPRAS = 'No se puede eliminar: el proveedor tiene compras asociadas.';

export const MENSAJE_PROVEEDOR_INEXISTENTE = 'El proveedor indicado no existe.';
export const MENSAJE_TIPO_IDENTIFICACION_INEXISTENTE = 'El tipo de identificación indicado no existe.';

/* --- Acciones de bitácora --- */

export const ACCION_ALTA = 'Alta de proveedor';
export const ACCION_MODIFICACION = 'Modificación de proveedor';
export const ACCION_CAMBIO_ESTADO = 'Cambio de estado de proveedor';

/* --- Largos de columna --- */

/**
 * **`varchar(20)`, no 25 ni «un número redondo»** (§2.b del #94). Si el DTO admitiera más, el usuario
 * recibiría un 500 en vez de un mensaje de validación — la trampa de §11.7 que ya costó tres tiquetes.
 */
export const LARGO_IDENTIFICACION = 20;
export const LARGO_TIPO_IDENTIFICACION = 15;
export const LARGO_RAZON_SOCIAL = 150;
export const LARGO_TELEFONO = 20;
export const LARGO_CORREO = 100;
export const LARGO_DIRECCION = 200;
export const LARGO_CONDICIONES_PAGO = 100;

/** `ContactosProveedor` — medido contra la base, **no** contra el documento de arranque. */
export const LARGO_CONTACTO_NOMBRE = 100;
export const LARGO_CONTACTO_CARGO = 50;

/* --- #95: productos suministrados y contactos --- */

/** Criterio 3 del #95, literal exacto. La `PK` lo impide; esto lo traduce a un mensaje humano. */
export const MENSAJE_PRODUCTO_YA_ASOCIADO = 'El producto ya está asociado a este proveedor.';

export const MENSAJE_ASOCIACION_INEXISTENTE = 'El producto no está asociado a este proveedor.';
export const MENSAJE_PRODUCTO_INEXISTENTE = 'El producto indicado no existe.';
export const MENSAJE_PRECIO_NEGATIVO = 'El costo de referencia no puede ser negativo.';
export const MENSAJE_CONTACTO_SIN_NOMBRE = 'Debe indicar el nombre del contacto.';
export const MENSAJE_CONTACTO_INEXISTENTE = 'El contacto indicado no existe.';

export const ACCION_PRODUCTO_ASOCIADO = 'Producto asociado a proveedor';
export const ACCION_PRECIO_ACTUALIZADO = 'Costo de referencia actualizado';
export const ACCION_PRODUCTO_DESASOCIADO = 'Producto desasociado de proveedor';
export const ACCION_CONTACTO_ALTA = 'Alta de contacto de proveedor';
export const ACCION_CONTACTO_MODIFICACION = 'Modificación de contacto de proveedor';
export const ACCION_CONTACTO_BAJA = 'Baja de contacto de proveedor';
