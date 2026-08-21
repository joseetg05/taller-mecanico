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
/**
 * Los diez estados del criterio 1 del #71, **por nombre**.
 *
 * **Sin ids a propósito.** La versión anterior de esta constante los traía numerados 1..6 mientras la
 * base los tiene en **1002 en adelante**, así que el filtro por estado de la pantalla consultaba un
 * estado inexistente y devolvía la lista vacía **sin ningún error** — la trampa §11.5 de la guía
 * técnica, que ya había costado dos pantallas.
 *
 * Los ids ahora vienen de `GET /ordenes/catalogos/estados`. Esta lista se usa sólo para el mock y para
 * espejar la máquina de transiciones, donde lo que importa es el nombre.
 */
export const ESTADOS_DE_ORDEN = [
    'Registrada',
    'Pendiente de aprobación',
    'Aprobada',
    'En proceso',
    'En espera de repuestos',
    'Suspendida',
    'Finalizada',
    'Facturada',
    'Entregada',
    'Cancelada'
];

/**
 * La máquina de transiciones del #71, **espejo de `sp_OrdenesTrabajo_ValidarTransicion`**.
 *
 * Sirve para decidir **qué botones se muestran**; la regla la impone el procedimiento. Si esta tabla se
 * desincroniza, la pantalla ofrece un botón que la API rechaza —o esconde uno que sí se puede—, y las
 * dos cosas son confusas. Cuando cambie una, cambian las dos.
 *
 * `'Cancelada'` sale de todo lo que no es terminal, así que se agrega aparte.
 * `'Aprobada'` y `'Entregada'` **no están en ningún destino**: tienen su propia acción (#66 y #76).
 */
export const TRANSICIONES_DE_ORDEN: Record<string, string[]> = {
    Registrada: ['Pendiente de aprobación'],
    'Pendiente de aprobación': ['En proceso'],
    Aprobada: ['En proceso', 'Suspendida'],
    'En proceso': ['En espera de repuestos', 'Suspendida', 'Finalizada'],
    'En espera de repuestos': ['En proceso', 'Suspendida'],
    Suspendida: ['En proceso'],
    Finalizada: ['Facturada'],
    Facturada: ['Finalizada'],
    Entregada: [],
    Cancelada: []
};

/**
 * Los estados **para el mock**, con id.
 *
 * Los identificadores son **sintéticos y sólo del mock**: nunca viajan a la API, porque cuando hay API
 * el catálogo se pide con `listarEstados()`. Se marcan con un rango alto para que, si alguno se
 * escapara a una petición, el fallo sea evidente en vez de silencioso — que es exactamente lo que pasó
 * con la lista numerada 1..6 (§11.5 de la guía).
 */
export const ESTADOS_DE_ORDEN_MOCK = ESTADOS_DE_ORDEN.map((nombre, indice) => ({
    estadoOrdenId: 9000 + indice,
    nombre,
    activo: true
}));

/** Los dos estados terminales: de ahí no se sale, ni con «Cancelar». */
export const ESTADOS_TERMINALES_DE_ORDEN = ['Entregada', 'Cancelada'];

/** Los destinos posibles desde un estado, ya con `'Cancelada'` donde corresponde. */
export function destinosDesde(estado: string | null): string[] {
    const actual = ESTADOS_DE_ORDEN.find((nombre) => nombre.toLowerCase() === (estado ?? '').toLowerCase());

    if (!actual || ESTADOS_TERMINALES_DE_ORDEN.includes(actual)) {
        return [];
    }

    return [...(TRANSICIONES_DE_ORDEN[actual] ?? []), 'Cancelada'];
}

/* --- Cambio de estado e historial (#71) --- */

/** Criterio 5 del #71, literal exacto. */
export const MENSAJE_CAMBIO_ESTADO_FALLIDO = 'No se pudo cambiar el estado de la orden, intente nuevamente.';

export const MENSAJE_ESTADO_CAMBIADO = 'Estado de la orden actualizado.';

/** Criterio 2 del #71: obligatoria por criterio, no por columna. El tope real es **300**. */
export const MENSAJE_OBSERVACION_REQUERIDA = 'Debe indicar una observación para el cambio de estado.';
export const LARGO_OBSERVACION_ESTADO = 300;

export const MENSAJE_ESTADO_INEXISTENTE = 'El estado indicado no existe o está inactivo.';
export const MENSAJE_TRANSICION_INVALIDA = 'La orden no puede pasar a ese estado desde el actual.';

export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de esta orden?';

/**
 * §2.e del #71, dicho en la pantalla: los dos destinos que **no** salen por acá.
 *
 * Si el desplegable los ofreciera, el usuario recibiría un 409 sin entender por qué existe el botón.
 */
export const AVISO_ESTADOS_CON_ACCION_PROPIA = 'Aprobar y registrar la entrega tienen su propia acción: no se cambian desde acá.';

export const SIN_CAMBIOS_DE_ESTADO = 'Sin cambios de estado registrados.';
export const MENSAJE_HISTORIAL_FALLIDO = 'No se pudo cargar el historial de la orden.';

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
