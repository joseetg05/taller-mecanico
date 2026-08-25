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

/* --- Movimientos de inventario (#87) --- */

/** Criterio 4 del #87, literal exacto. */
export const MENSAJE_EXISTENCIA_NEGATIVA = 'La operación dejaría la existencia en negativo.';

/** Criterio 5 del #87, literal exacto. */
export const MENSAJE_MOVIMIENTO_REGISTRADO = 'Movimiento registrado correctamente.';
export const MENSAJE_MOVIMIENTO_FALLIDO = 'No se pudo registrar el movimiento, intente nuevamente.';

export const MENSAJE_CANTIDAD_INVALIDA = 'La cantidad del movimiento debe ser mayor que cero.';

/** §2.d del #87: el traslado toca **dos** bodegas y son **dos** movimientos (#89). */
export const MENSAJE_USE_TRASLADO = 'Para un traslado entre bodegas use la acción de traslado.';

/**
 * §2.e del #87 — **la cantidad siempre es positiva y el signo lo pone el tipo.**
 *
 * Si se aceptara negativa, un «ajuste positivo» de `-5` sería una salida sin ningún rastro de que lo
 * fue. Se dice en el formulario para que nadie intente escribir el signo a mano.
 */
export const AVISO_CANTIDAD_POSITIVA = 'La cantidad siempre es positiva: el tipo de movimiento decide si suma o resta.';

/**
 * §2.c del #87 — **la autorización del negativo es un permiso, no una casilla.**
 *
 * Y la clave es la del #68, `inventario/autorizar-negativo`: el documento del #87 propone otro nombre,
 * pero dos claves para autorizar lo mismo dejarían la mitad de los roles autorizando y la otra mitad no.
 */
export const AVISO_AUTORIZACION_NEGATIVO = 'Dejar la existencia en negativo requiere un permiso especial; si no lo tiene, la operación se rechaza.';

export const MENSAJE_SIN_MOVIMIENTOS = 'Todavía no hay movimientos registrados.';
export const MENSAJE_SIN_MOVIMIENTOS_FILTRADOS = 'No se encontraron movimientos con ese criterio.';
export const MENSAJE_CARGA_MOVIMIENTOS_FALLIDA = 'No se pudieron cargar los movimientos, intente nuevamente.';

/** Cómo se lee el signo de un tipo, para no repetir el `switch` en la pantalla. */
export const etiquetaDeSigno = (signo: number): string => (signo > 0 ? 'Entrada' : signo < 0 ? 'Salida' : 'Traslado');
export const severidadDeSigno = (signo: number): 'success' | 'danger' | 'info' => (signo > 0 ? 'success' : signo < 0 ? 'danger' : 'info');

/* --- Ajustes y producto dañado (#88) --- */

/**
 * Criterio 5 del #88, literal exacto.
 *
 * §2.d: **es la misma validación que el criterio 4 del #87 con otro texto**, y por eso el literal viaja
 * al procedimiento general en vez de escribirse dos veces. Acá está para poder reconocerlo.
 */
export const MENSAJE_AJUSTE_SUPERA_EXISTENCIA = 'El ajuste supera la existencia disponible.';

export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo del ajuste.';
export const MENSAJE_AJUSTE_CERO = 'El ajuste debe ser distinto de cero.';

export const MENSAJE_AJUSTE_REGISTRADO = 'Ajuste registrado correctamente.';
export const MENSAJE_DANIO_REGISTRADO = 'Baja por producto dañado registrada.';
export const MENSAJE_AJUSTE_FALLIDO = 'No se pudo registrar el ajuste, intente nuevamente.';

export const CONFIRMAR_AJUSTE = '¿Desea aplicar este ajuste de inventario?';
export const CONFIRMAR_DANIO = '¿Desea registrar la baja por producto dañado?';

/**
 * §2.c del #88: **la bitácora es obligatoria acá**, aunque `MovimientosInventario` ya guarde el usuario y
 * las existencias. Un ajuste es justamente la operación que alguien podría usar para tapar un faltante,
 * y la bitácora es donde eso se mira. Se dice en el formulario.
 */
export const AVISO_AJUSTE_AUDITADO = 'El ajuste queda en la bitácora con su motivo, el usuario y las existencias anterior y posterior.';

/** §2.e: el motivo es obligatorio **siempre**, y el tope es el real de la columna. */
export const LARGO_MOTIVO_AJUSTE = 300;

/**
 * Los tipos que hay que **distinguir visualmente** en la lista (§4 del #88): es lo que alguien va a
 * buscar cuando el inventario no cuadre.
 */
export const TIPOS_DE_REVISION = ['Ajuste positivo', 'Ajuste negativo', 'Producto dañado'];

export const esMovimientoDeRevision = (tipo: string): boolean => TIPOS_DE_REVISION.includes(tipo);

/* --- Traslados entre bodegas (#89) --- */

/** Criterio 2 del #89, literal exacto. */
export const MENSAJE_MISMA_BODEGA = 'La bodega de origen y destino no pueden ser la misma.';

/**
 * Criterio 3 del #89, literal exacto.
 *
 * §2.b: **por bodega, no total.** Y acá **no hay permiso que lo levante**, a diferencia del #87 y del
 * #88: si el material no estaba en el origen, no se movió. No es una decisión de negocio, es aritmética.
 */
export const MENSAJE_ORIGEN_SIN_EXISTENCIA = 'La bodega de origen no tiene existencia suficiente.';

/** Criterio 5 del #89, literal exacto. */
export const MENSAJE_TRASLADO_REGISTRADO = 'Traslado registrado correctamente.';
export const MENSAJE_TRASLADO_FALLIDO = 'No se pudo registrar el traslado, intente nuevamente.';

export const CONFIRMAR_TRASLADO = '¿Desea registrar el traslado entre bodegas?';

/**
 * Criterio 4 del #89, dicho antes de confirmar: **la existencia total no cambia.**
 *
 * Es la diferencia entre un traslado y un ajuste, y conviene que quien lo registra la tenga clara.
 */
export const DETALLE_TRASLADO = 'El material cambia de bodega: la existencia total del producto no cambia.';

/**
 * §2.c del #89 — **el traslado son dos filas con el mismo tipo.**
 *
 * Lo único que las liga es el `DocumentoReferencia` (`TRA-<año>-<4 dígitos>`), así que la lista lo
 * muestra: sin él, dos filas idénticas salvo la bodega y nadie puede reconstruir el par.
 */
export const PREFIJO_TRASLADO = 'TRA-';

export const esMovimientoDeTraslado = (documentoReferencia: string | null): boolean => Boolean(documentoReferencia?.startsWith(PREFIJO_TRASLADO));

/* --- Actualización automática de existencias (#90) --- */

/**
 * §2.a del #90 — **de las tres fuentes del criterio, dos no existen todavía.**
 *
 * Las compras son el #96 en adelante y las ventas el #101. Este tiquete construye **el contrato** que esos
 * módulos van a usar; el único que descuenta hoy es el consumo de repuestos de la orden (#70).
 *
 * Se dice en la pantalla para que nadie busque un movimiento de compra que no puede existir.
 */
export const AVISO_FUENTES_PENDIENTES = 'Hoy sólo el consumo de repuestos de una orden mueve el inventario solo: las compras y las ventas son módulos posteriores.';

/** Criterio 5 del #90: la alerta de existencia mínima. */
export const TITULO_ALERTAS = 'Alertas de existencia mínima';
export const MENSAJE_SIN_ALERTAS = 'No hay alertas de existencia mínima.';
export const MENSAJE_ALERTA_LEIDA = 'Alerta marcada como leída.';
export const MENSAJE_ALERTAS_FALLIDAS = 'No se pudieron cargar las alertas.';

/**
 * §2.d del #90, dicho donde se ve: **la comparación es contra la suma de todas las bodegas.**
 *
 * `Productos.ExistenciaMinima` es una sola por producto mientras la existencia vive por bodega, así que
 * mirar una sola bodega alertaría sin motivo en un producto repartido. Y la alerta se genera **sólo al
 * cruzar** el mínimo, no en cada salida posterior.
 */
export const AVISO_ALERTA_POR_TOTAL = 'El mínimo se compara contra la existencia total del producto, no contra la de una bodega; la alerta se genera cuando la cruza.';

/* ------------------------------------------------------------------
   #91 — Existencias bajo mínimo
   ------------------------------------------------------------------ */

export const TITULO_BAJO_MINIMO = 'Existencias bajo mínimo';
export const MENSAJE_SIN_BAJO_MINIMO = 'No hay productos en existencia mínima.';
export const MENSAJE_SIN_BAJO_MINIMO_FILTRADOS = 'Ningún producto coincide con la búsqueda.';
export const MENSAJE_CARGA_BAJO_MINIMO_FALLIDA = 'No se pudo cargar la lista de productos bajo mínimo.';

/**
 * §2.c del #91. **«Sugerido», no «principal»**: `ProductosXProveedores` no tiene columna que diga
 * cuál es el principal, así que la API devuelve el de menor precio de compra.
 */
export const ETIQUETA_PROVEEDOR_SUGERIDO = 'Proveedor sugerido';

/** Con la tabla de proveedores vacía (hasta el #94/#95) la columna sale así. No es un error. */
export const MENSAJE_SIN_PROVEEDOR = 'Sin proveedor registrado';

/** El rótulo de la tarjeta del panel (#91, criterio 2). */
export const TARJETA_BAJO_MINIMO = 'Productos bajo mínimo';

/**
 * Lo que muestra la tarjeta cuando el endpoint falla: **un guion, no un error a pantalla completa**.
 * El panel no se cae porque un indicador no cargue (§2.a).
 */
export const CONTEO_NO_DISPONIBLE = '—';

/* ------------------------------------------------------------------
   #92 — Kardex de movimientos
   ------------------------------------------------------------------ */

export const TITULO_KARDEX = 'Historial de movimientos';

/** Criterio 5, literal exacto. La pantalla ofrece **Reintentar** al lado. */
export const MENSAJE_KARDEX_FALLIDO = 'No se pudo cargar el historial de movimientos, intente nuevamente.';

/** Sin producto elegido la pantalla **lo pide**, en vez de listar todo (eso es el listado del #87). */
export const MENSAJE_ELEGIR_PRODUCTO = 'Elegí un producto para ver su historial de movimientos.';

export const MENSAJE_SIN_MOVIMIENTOS_KARDEX = 'El producto no tiene movimientos registrados.';
export const MENSAJE_SIN_MOVIMIENTOS_KARDEX_FILTRADOS = 'Ningún movimiento coincide con los filtros.';

/**
 * Criterio 3. **Advierte y no bloquea**: es información para quien investiga, no un error de la
 * consulta. El descuadre significa que alguien escribió `ExistenciasProductos` por fuera del
 * procedimiento, que es justo lo que el #87 quiso evitar.
 */
export const TITULO_DESCUADRE = 'La existencia registrada no coincide con el historial de movimientos';

export const MENSAJE_CUADRE_CORRECTO = 'El historial de movimientos cuadra con la existencia actual en todas las bodegas.';

/**
 * §2.c — **CSV y no PDF ni XLSX.** Se abre en Excel sin plugins y no necesita librería nueva; meter
 * una acá es una decisión que le corresponde al #109, que sí necesita PDF.
 */
export const ETIQUETA_EXPORTAR = 'Exportar CSV';
export const MENSAJE_EXPORTACION_FALLIDA = 'No se pudo exportar el historial de movimientos, intente nuevamente.';
export const MENSAJE_EXPORTACION_VACIA = 'No hay movimientos para exportar.';

/**
 * `;` y BOM UTF-8, los dos a propósito: Excel en español parte por `;` —con `,` mete todo en una
 * columna— y sin BOM rompe los acentos. Es el detalle por el que un export «funciona» en la demo y
 * no en la máquina del contador.
 */
export const SEPARADOR_CSV = ';';
export const BOM_UTF8 = '﻿';

/* ------------------------------------------------------------------
   #93 — Autorizar existencia negativa
   ------------------------------------------------------------------ */

/**
 * Criterio 2, literal exacto — **lo que ve quien NO tiene el permiso**.
 *
 * Va *junto* con el literal del bloqueo, no en su lugar: el bloqueo dice **qué pasó** («La existencia
 * disponible es insuficiente.») y éste dice **qué hacer**. Hasta el #93 sólo se mostraba el primero y
 * el operador no se enteraba de que la autorización existía.
 */
export const MENSAJE_REQUIERE_AUTORIZACION = 'Requiere autorización de un supervisor para continuar.';

export const CLAVE_AUTORIZAR_NEGATIVO = 'inventario/autorizar-negativo';

export const TITULO_AUTORIZAR_NEGATIVO = 'Autorizar existencia negativa';
export const MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO = 'Indicá el motivo de la autorización.';
export const MENSAJE_AUTORIZACION_REGISTRADA = 'Autorización registrada.';
export const MENSAJE_AUTORIZACION_FALLIDA = 'No se pudo registrar la autorización, intente nuevamente.';

/** Quien firma tiene que ver **qué** firma, como en el #77. */
export const AVISO_AUTORIZACION_QUEDA_REGISTRADA = 'La excepción queda registrada en la bitácora con tu usuario, la fecha y el motivo.';

/** Largo de la columna `MovimientosInventario.Observaciones` y de `Bitacoras.Descripcion`. */
export const LARGO_MOTIVO_AUTORIZACION = 300;

/**
 * Reconoce el bloqueo por existencia negativa para poder ofrecer la salida del criterio 2.
 *
 * Se mira **el texto** porque los tres literales del bloqueo —el del #87, el del #70 y el del #88—
 * son distintos a propósito y todos llegan con el mismo 409. Frágil si alguien reescribe los
 * literales, y por eso están todos acá y no dispersos por las pantallas.
 */
export const esBloqueoPorExistencia = (mensaje: string): boolean =>
    /existencia\s+(disponible\s+es\s+insuficiente|en\s+negativo)|supera\s+la\s+existencia\s+disponible/i.test(mensaje);

/** Lo que se le dice a quien **sí** puede autorizar: el bloqueo ocurrió, y hay una salida acá mismo. */
export const MENSAJE_AUTORIZACION_DISPONIBLE = 'Podés autorizar la excepción indicando el motivo.';

/**
 * Reconoce el rechazo por **falta de motivo** de la autorización (#93).
 *
 * Hace falta porque quien **sí** tiene el permiso nunca ve el bloqueo del criterio 4: la API le pasa
 * `@PermiteNegativo = 1` y el procedimiento le responde «falta el motivo», no «existencia
 * insuficiente». Sin reconocer este segundo mensaje, el supervisor recibía un error genérico y **no
 * se le ofrecía el diálogo** que el criterio 2 le promete.
 */
export const esFaltaDeMotivoAutorizacion = (mensaje: string): boolean => /motivo de la autorizaci[óo]n/i.test(mensaje);
