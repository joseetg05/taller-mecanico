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

/* ------------------------------------------------------------------
   #95 — Productos suministrados y contactos
   ------------------------------------------------------------------ */

/** Criterio 3, literal exacto. La `PK` lo impide; la API lo traduce a esto. */
export const MENSAJE_PRODUCTO_YA_ASOCIADO = 'El producto ya está asociado a este proveedor.';

export const MENSAJE_CONTACTO_SIN_NOMBRE = 'Debe indicar el nombre del contacto.';

export const TITULO_PRODUCTOS_SUMINISTRADOS = 'Productos suministrados';
export const TITULO_CONTACTOS = 'Contactos';

export const MENSAJE_SIN_PRODUCTOS_ASOCIADOS = 'Este proveedor no tiene productos asociados.';
export const MENSAJE_SIN_CONTACTOS = 'Este proveedor no tiene contactos registrados.';

export const MENSAJE_PRODUCTO_ASOCIADO = 'Producto asociado.';
export const MENSAJE_PRECIO_ACTUALIZADO = 'Costo de referencia actualizado.';
export const MENSAJE_PRODUCTO_DESASOCIADO = 'Producto desasociado.';
export const MENSAJE_CONTACTO_GUARDADO = 'Contacto guardado.';
export const MENSAJE_CONTACTO_ELIMINADO = 'Contacto eliminado.';

export const MENSAJE_DETALLE_FALLIDO = 'No se pudo cargar el detalle del proveedor, intente nuevamente.';
export const MENSAJE_ASOCIACION_FALLIDA = 'No se pudo guardar la asociación, intente nuevamente.';
export const MENSAJE_CONTACTO_FALLIDO = 'No se pudo guardar el contacto, intente nuevamente.';

/** Criterio 5: se confirma antes de borrar. */
export const CONFIRMAR_DESASOCIAR = '¿Quitar este producto del proveedor? La asociación se elimina y el costo de referencia se pierde.';

/**
 * En contactos **se pierde información de verdad**: `ContactosProveedor` no tiene columna `Estado`,
 * así que no hay «desactivar» y el borrado es definitivo. La confirmación lo dice.
 */
export const CONFIRMAR_ELIMINAR_CONTACTO = '¿Eliminar este contacto? No se puede desactivar: el borrado es definitivo.';

/** El de menor id. Ver `sp_ContactosProveedor_ListarPorProveedor`. */
export const ETIQUETA_PRINCIPAL = 'Principal';
export const AVISO_PRINCIPAL_DERIVADO = 'El contacto principal es el primero de la lista: la tabla no tiene una marca para elegirlo.';

/* ------------------------------------------------------------------
   #96 — Compras y saldos del proveedor
   ------------------------------------------------------------------ */

export const TITULO_COMPRAS = 'Compras';
export const TITULO_SALDOS = 'Saldos';

/** Criterio 5, literal exacto. La pantalla ofrece **Reintentar** al lado. */
export const MENSAJE_INFO_PROVEEDOR_FALLIDA = 'No se pudo cargar la información del proveedor, intente nuevamente.';

export const MENSAJE_SIN_COMPRAS = 'Este proveedor no tiene compras registradas.';
export const MENSAJE_SIN_COMPRAS_FILTRADAS = 'Ninguna compra coincide con los filtros.';
export const MENSAJE_SIN_SALDO = 'Este proveedor no tiene compras con saldo pendiente.';

export const ETIQUETA_TOTAL_ADEUDADO = 'Total adeudado';

/**
 * §2.a del #96 — **el criterio 4 no se pudo cumplir y la pantalla lo dice.**
 *
 * `Compras` no tiene fecha de vencimiento y `Proveedores.CondicionesPago` es texto libre
 * (`varchar(100)`): «Crédito 30 días», «30 días», «Contado», «15/30»… Sacar un plazo de ahí es
 * adivinar, y adivinar significaría **marcar como vencida una compra que no lo está, delante de un
 * proveedor**.
 *
 * En vez de una marca que puede estar mal, la lista va de la más vieja a la más nueva —que es lo que
 * se paga antes— y se muestran los días transcurridos junto a las condiciones, sin afirmar nada.
 */
export const AVISO_SIN_VENCIMIENTO =
    'El sistema no calcula el vencimiento: las condiciones de pago son texto libre y la compra no guarda una fecha de vencimiento. Las más antiguas se muestran primero.';

/** Las compras con saldo se ordenan por antigüedad; a partir de acá se resaltan como contexto. */
export const DIAS_PARA_DESTACAR = 30;
