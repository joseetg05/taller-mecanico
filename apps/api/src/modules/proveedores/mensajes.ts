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
