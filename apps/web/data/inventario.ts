/**
 * Reglas y literales del módulo de inventario (#86 al #90).
 *
 * Las mismas reglas que `sql/procedimientos/inventario.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 2 del #86, literal exacto. **Propio del módulo**, no el genérico del proyecto. */
export const MENSAJE_NOMBRE_REQUERIDO = 'Debe ingresar el nombre de la bodega.';

/** Criterio 3 del #86, literal exacto. El número de productos va **aparte**, no dentro del texto. */
export const MENSAJE_BODEGA_CON_EXISTENCIAS = 'No se puede desactivar: la bodega tiene existencias.';

/**
 * Criterio 4 del #86, literal exacto.
 *
 * **El borrado no existe**, y no es una omisión: el criterio 6 no lista un `_Eliminar`, el proyecto no
 * borra catálogos —los desactiva— y borrar una bodega con movimientos rompería la trazabilidad que el
 * #87 existe para dar. Este literal se muestra donde estaría el botón, para explicar por qué no está.
 */
export const MENSAJE_BODEGA_CON_MOVIMIENTOS = 'No se puede eliminar: la bodega tiene movimientos históricos.';

/** Criterio 5 del #86, literal exacto. */
export const MENSAJE_BODEGA_GUARDADA = 'Bodega guardada correctamente.';
export const MENSAJE_BODEGA_FALLIDA = 'No se pudo guardar la bodega, intente nuevamente.';

export const MENSAJE_NOMBRE_REPETIDO = 'Ya existe una bodega con ese nombre.';

export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de esta bodega?';

/**
 * §2.a del #86 — **la descripción del criterio 1 no tiene columna.**
 *
 * `Bodegas` tiene nombre, ubicación y estado. El formulario **no muestra** un campo de descripción,
 * porque un campo que no se guarda es peor que no tenerlo. Petición de esquema anotada.
 */
export const AVISO_SIN_DESCRIPCION = 'La bodega guarda nombre, ubicación y estado: la base todavía no tiene una columna de descripción.';

/**
 * §2.d del #86 — **cuál tabla dice la verdad.**
 *
 * `ExistenciasProductos` es la verdad sobre dónde está un producto; `Productos.BodegaID` es sólo su
 * bodega por omisión. Desactivar una bodega que es la predeterminada de algún producto deja al consumo
 * de repuestos (#70) sin bodega de salida, y eso conviene decirlo.
 */
export const avisoDePredeterminada = (productos: number): string =>
    `${productos} producto(s) tienen esta bodega como predeterminada: al desactivarla, el consumo de repuestos se queda sin bodega de salida.`;

export const MENSAJE_SIN_BODEGAS = 'Todavía no hay bodegas registradas.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron bodegas con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las bodegas, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de bodegas.';

export const LARGOS_DE_BODEGA = { nombre: 100, ubicacion: 175 };
