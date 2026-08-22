/**
 * Literales y constantes del módulo de proveedores (#94, y base del #95).
 */

export const TITULO_PROVEEDORES = 'Proveedores';

/* --- Literales exactos de los criterios --- */

/** Criterio 2. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

/** Criterio 3. */
export const MENSAJE_IDENTIFICACION_REPETIDA = 'Ya existe un proveedor con esa identificación.';

/**
 * Criterio 5. **Hoy no se puede disparar**: `Compras` está vacía hasta el #97.
 *
 * Se muestra igual como explicación de por qué el borrado no se ofrece, que es la decisión del #86.
 */
export const MENSAJE_TIENE_COMPRAS = 'No se puede eliminar: el proveedor tiene compras asociadas.';

/* --- Mensajes de la pantalla --- */

export const MENSAJE_PROVEEDOR_REGISTRADO = 'Proveedor registrado.';
export const MENSAJE_PROVEEDOR_ACTUALIZADO = 'Proveedor actualizado.';
export const MENSAJE_ESTADO_ACTUALIZADO = 'Estado del proveedor actualizado.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los proveedores, intente nuevamente.';
export const MENSAJE_GUARDADO_FALLIDO = 'No se pudo guardar el proveedor, intente nuevamente.';
export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado del proveedor, intente nuevamente.';
export const MENSAJE_SIN_PROVEEDORES = 'Todavía no hay proveedores registrados.';
export const MENSAJE_SIN_PROVEEDORES_FILTRADOS = 'Ningún proveedor coincide con la búsqueda.';

/**
 * **No hay borrado**, igual que en bodegas (#86): el criterio 6 no nombra un `_Eliminar` y borrar un
 * proveedor con compras rompería la trazabilidad. La pantalla lo dice en vez de esconderlo.
 */
export const AVISO_SIN_BORRADO = 'Los proveedores no se eliminan: se desactivan para conservar el historial de compras.';

export const CONFIRMAR_DESACTIVAR = '¿Desactivar este proveedor? Dejará de ofrecerse en compras nuevas y su historial se conserva.';
export const CONFIRMAR_ACTIVAR = '¿Activar este proveedor? Volverá a ofrecerse en compras nuevas.';

/**
 * `confirmDialog` **no tiene tope de ancho**: con un mensaje largo se estira de borde a borde
 * (§11.4 de la guía).
 */
export const ANCHO_CONFIRMACION = { maxWidth: '32rem' };

/* --- Largos, medidos contra las columnas (§11.7) --- */

export const LARGO_IDENTIFICACION = 20;
export const LARGO_TIPO_IDENTIFICACION = 15;
export const LARGO_RAZON_SOCIAL = 150;
export const LARGO_TELEFONO = 20;
export const LARGO_CORREO = 100;
export const LARGO_DIRECCION = 200;
export const LARGO_CONDICIONES_PAGO = 100;
export const LARGO_CONTACTO_NOMBRE = 100;
export const LARGO_CONTACTO_CARGO = 50;

/**
 * §2.c del #94 — **desplegable, no texto libre.**
 *
 * `Proveedores.TipoIdentificacion` es `varchar(15)` sin `CHECK` ni catálogo. El **#198** lo convierte
 * en catálogo e incluye explícitamente esta columna; estos son sus valores, escritos acá mientras
 * tanto. El día que llegue el catálogo se cambia **el origen de la lista y nada más** — dejarlo como
 * texto libre ahora obligaría a migrar datos después.
 */
export const TIPOS_DE_IDENTIFICACION = [
    { label: 'Jurídica', value: 'Jurídica' },
    { label: 'Física', value: 'Física' },
    { label: 'DIMEX', value: 'DIMEX' },
    { label: 'NITE', value: 'NITE' },
    { label: 'Pasaporte', value: 'Pasaporte' }
];
