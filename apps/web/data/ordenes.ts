/**
 * Reglas y literales del módulo de órdenes de trabajo (#65 y #63).
 *
 * Las mismas reglas que `sql/procedimientos/ordenes.sql`: si el mock fuera más permisivo, la pantalla
 * parecería andar sin API y fallaría con ella.
 */

/** Criterio 5 del #65, literal exacto. */
export const MENSAJE_ALTA_EXITOSA = 'Orden de trabajo creada correctamente.';

/** Criterio 5 del #65, literal exacto. **Conservando los datos** del formulario. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo crear la orden, intente nuevamente.';

/** Criterio 3 del #65: vehículo y fecha estimada. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

export const MENSAJE_ORDEN_INEXISTENTE = 'La orden de trabajo no existe.';
export const MENSAJE_VEHICULO_INVALIDO = 'El vehículo seleccionado no existe o está inactivo.';

/**
 * §2.a del #65 — **el hallazgo del tiquete, escrito donde la pantalla lo puede mostrar.**
 *
 * `OrdenesTrabajo.CotizacionID` es `NOT NULL`, así que el «Nueva orden» del requerimiento no es
 * representable hoy. El campo es opcional en todo el camino y la API lo exige **sólo porque la
 * columna lo exige**. Ver `docs/DUDAS-41-65.md`.
 */
export const MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA =
    'Hoy toda orden de trabajo debe partir de una cotización: la columna OrdenesTrabajo.CotizacionID no admite nulos. Genere la cotización primero.';

/** El aviso que la pantalla muestra **antes** de que el usuario intente guardar sin cotización. */
export const AVISO_COTIZACION_OBLIGATORIA =
    'Toda orden debe partir de una cotización aprobada: así está definida la base de datos hoy. Elegí la cotización y sus líneas autorizadas se precargan.';

/** §2.f: los tres valores exactos del CHECK, con mayúscula inicial y sin acentos. */
export const PRIORIDADES = [
    { etiqueta: 'Baja', valor: 'Baja' },
    { etiqueta: 'Media', valor: 'Media' },
    { etiqueta: 'Alta', valor: 'Alta' }
];

export const MENSAJE_PRIORIDAD_INVALIDA = 'La prioridad debe ser Baja, Media o Alta.';

export const PRIORIDAD_POR_OMISION = 'Media';

/** El estado inicial del criterio 4. */
export const ESTADO_INICIAL = 'Registrada';

/**
 * Los seis estados que siembra `sp_OrdenesTrabajo_SembrarEstados`, en el mismo orden y con los mismos
 * nombres. El ciclo completo, no sólo el inicial: el #63 y los tiquetes de seguimiento lo consumen.
 */
export const ESTADOS_DE_ORDEN = [
    { id: 1, nombre: 'Registrada' },
    { id: 2, nombre: 'En proceso' },
    { id: 3, nombre: 'En espera de repuestos' },
    { id: 4, nombre: 'Finalizada' },
    { id: 5, nombre: 'Entregada' },
    { id: 6, nombre: 'Cancelada' }
];

/* --- Líneas de la orden (#68) --- */

/** Criterio 5 del #68, literal exacto. */
export const MENSAJE_ORDEN_ACTUALIZADA = 'Orden actualizada correctamente.';

export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar la orden, intente nuevamente.';

/** Criterio 4 del #68, literal exacto. Es un aviso con autorización, no un rechazo definitivo. */
export const MENSAJE_EXISTENCIA_INSUFICIENTE = 'La cantidad supera la existencia disponible.';

/**
 * Lo que la pantalla dice cuando el aviso del criterio 4 se convierte en un 409: **el usuario no
 * puede «aceptar» por su cuenta**, hace falta el permiso `inventario/autorizar-negativo`. Decirlo
 * evita que reintente diez veces la misma cantidad.
 */
export const DETALLE_AUTORIZACION_REQUERIDA = 'Se necesita la autorización de un supervisor para trabajar por encima de la existencia.';

export const MENSAJE_ORDEN_NO_EDITABLE = 'No se pueden cambiar las líneas de una orden finalizada, facturada, entregada o cancelada.';

export const MENSAJE_CANTIDAD_INVALIDA = 'La cantidad debe ser mayor que cero.';

export const CONFIRMAR_QUITAR_LINEA = '¿Desea quitar esta línea de la orden?';

/**
 * §2.a del #68 — **el descuento del criterio 1 no se implementa por línea.**
 *
 * `ServiciosXOrdenTrabajo` tiene exactamente `Cantidad` y `PrecioUnitario`: **no hay columna de
 * descuento**. Meterlo en el precio unitario haría que el historial del vehículo (#47) mintiera sobre
 * lo que costó el trabajo, así que el descuento se queda donde el esquema lo puso: en la cotización,
 * a nivel documento. La pantalla lo dice en vez de callarlo.
 */
export const AVISO_SIN_DESCUENTO_POR_LINEA =
    'El descuento se aplica en la cotización, a nivel del documento: la orden no guarda descuento por línea.';

/** §2.d del #68: agregar la línea **no descuenta**. El consumo es el #70. */
export const AVISO_NO_DESCUENTA_INVENTARIO = 'Agregar un repuesto reserva el trabajo, no descuenta la existencia: eso ocurre al consumirlo.';

/** Los cuatro estados terminales: en ellos las líneas no se tocan (#68). */
export const ESTADOS_SIN_EDICION_DE_LINEAS = ['Finalizada', 'Facturada', 'Entregada', 'Cancelada'];

export const sePuedeEditarLineas = (estado: string | null): boolean =>
    !ESTADOS_SIN_EDICION_DE_LINEAS.some((nombre) => nombre.toLowerCase() === (estado ?? '').toLowerCase());

/**
 * El total del criterio 5 del #68, con **la misma fórmula que la API y que el #43**:
 * `SUM(cantidad * precioUnitario)` de las dos listas, y `null` cuando no hay ninguna línea.
 *
 * Si el mock sumara distinto que la base, la misma orden mostraría dos números según haya API o no.
 */
export function totalDeOrden(
    servicios: { cantidad: number | null; precioUnitario: number | null }[],
    repuestos: { cantidad: number | null; precioUnitario: number | null }[]
): number | null {
    if (servicios.length === 0 && repuestos.length === 0) {
        return null;
    }

    const sumar = (lineas: { cantidad: number | null; precioUnitario: number | null }[]) =>
        lineas.reduce((total, linea) => total + Number(linea.cantidad ?? 0) * Number(linea.precioUnitario ?? 0), 0);

    return sumar(servicios) + sumar(repuestos);
}

export const MENSAJE_LINEA_INVALIDA = 'La línea indicada no pertenece a esta orden.';

export const MENSAJE_SIN_ORDENES = 'Todavía no hay órdenes de trabajo registradas.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron órdenes con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las órdenes, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de órdenes.';
export const MENSAJE_SIN_COTIZACIONES_APROBADAS = 'No hay cotizaciones aprobadas pendientes de convertir en orden.';

export const SIN_SERVICIOS = 'Sin mano de obra en la orden.';
export const SIN_REPUESTOS = 'Sin repuestos en la orden.';
export const SIN_HISTORIAL = 'Sin movimientos de estado.';

export const severidadDeEstado = (estado: string | null): 'success' | 'info' | 'warning' | 'danger' | null => {
    switch ((estado ?? '').toLowerCase()) {
        case 'entregada':
        case 'finalizada':
            return 'success';
        case 'en proceso':
            return 'info';
        case 'registrada':
        case 'en espera de repuestos':
            return 'warning';
        case 'cancelada':
            return 'danger';
        default:
            return null;
    }
};

export const severidadDePrioridad = (prioridad: string): 'success' | 'warning' | 'danger' | null => {
    switch ((prioridad ?? '').toLowerCase()) {
        case 'alta':
            return 'danger';
        case 'media':
            return 'warning';
        case 'baja':
            return 'success';
        default:
            return null;
    }
};

/** El consecutivo `ORD-<año>-<4 dígitos>`, con el mismo formato que el procedimiento. */
export function siguienteCodigo(codigos: string[], anio = new Date().getFullYear()): string {
    const prefijo = `ORD-${anio}-`;
    const maximo = codigos
        .filter((codigo) => codigo.startsWith(prefijo))
        .map((codigo) => Number(codigo.slice(prefijo.length)))
        .filter((numero) => Number.isFinite(numero))
        .reduce((mayor, numero) => Math.max(mayor, numero), 0);

    return `${prefijo}${String(maximo + 1).padStart(4, '0')}`;
}

/**
 * El mapeo de una línea de cotización a una línea de orden (decisión T3, y lo que el #63 usa).
 *
 * `ServiciosXCotizaciones` guarda `HorasManoObra` y `CostoManoObra` **total**;
 * `ServiciosXOrdenTrabajo` guarda `Cantidad` y `PrecioUnitario`. No hay correspondencia 1 a 1, así
 * que: **cantidad ← horas**, y **precio unitario ← costo / horas**.
 *
 * Con horas nulas o en cero la división no existe: entonces la línea va con **cantidad 1 y el costo
 * completo como precio unitario**, que conserva el importe. Perder el importe sería peor que perder
 * el detalle de las horas.
 */
export function lineaDeServicioParaOrden(horasManoObra: number | null, costoManoObra: number | null): { cantidad: number; precioUnitario: number } {
    const horas = Number(horasManoObra) || 0;
    const costo = Number(costoManoObra) || 0;

    if (horas <= 0) {
        return { cantidad: 1, precioUnitario: costo };
    }

    return { cantidad: horas, precioUnitario: Math.round((costo / horas) * 100) / 100 };
}
