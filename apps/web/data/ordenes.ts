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

/* --- Actividad y horas del empleado (#69) --- */

/** Criterio 4 del #69, literal exacto. */
export const MENSAJE_ACTIVIDAD_REGISTRADA = 'Actividad registrada correctamente.';

export const MENSAJE_ACTIVIDAD_FALLIDA = 'No se pudo registrar la actividad, intente nuevamente.';

/** Criterio 2 del #69, literal exacto. */
export const MENSAJE_FECHAS_INVERTIDAS = 'La fecha de finalización no puede ser anterior a la de inicio.';

/** Criterio 3 del #69, literal exacto. */
export const MENSAJE_HORAS_INVALIDAS = 'Las horas trabajadas deben ser mayores a cero.';

/** Criterio 5 del #69, literal exacto. **La regla la impone la API**; acá está para poder mostrarla. */
export const MENSAJE_NO_ASIGNADO = 'No está asignado a esta orden de trabajo.';

/**
 * §2.d del #69: `EstadoActividad` es `varchar(20)` sin CHECK ni catálogo, así que la lista la sostiene
 * el código. **La misma que en `mensajes.ts` de la API**, o el desplegable ofrecería un valor que el
 * procedimiento rechaza.
 */
export const ESTADOS_DE_ACTIVIDAD = [
    { etiqueta: 'Pendiente', valor: 'Pendiente' },
    { etiqueta: 'En proceso', valor: 'En proceso' },
    { etiqueta: 'Finalizada', valor: 'Finalizada' }
];

export const MENSAJE_ESTADO_ACTIVIDAD_INVALIDO = 'El estado de la actividad debe ser Pendiente, En proceso o Finalizada.';

/**
 * §2.a del #69, dicho donde el usuario lo pueda leer: **una actividad por mecánico y por orden**.
 *
 * La asignación y la actividad son la misma fila del esquema, así que volver a registrar **corrige** lo
 * anterior en vez de agregar una jornada nueva. Sin este aviso, alguien registraría dos veces
 * esperando que se sumen.
 */
export const AVISO_UNA_ACTIVIDAD_POR_MECANICO = 'Cada mecánico tiene una actividad por orden: volver a registrar corrige la anterior.';

/**
 * **No hay costo de hora de referencia en `Empleados`** —medido: la tabla no tiene esa columna—, así
 * que el costo se escribe a mano cada vez. Si el negocio lo quiere precargado, es una columna nueva.
 */
export const AVISO_COSTO_HORA_MANUAL = 'El costo de la hora se escribe a mano: el catálogo de empleados no guarda una tarifa de referencia.';

export const SIN_ACTIVIDAD = 'Sin actividad registrada.';
export const SIN_MECANICOS = 'Sin mecánicos asignados.';

/** El costo de mano de obra de una asignación, con la misma cuenta que la base. */
export const costoDeManoObra = (mecanico: { horasTrabajadas: number | null; costoHora: number | null }): number =>
    Number(mecanico.horasTrabajadas ?? 0) * Number(mecanico.costoHora ?? 0);

/**
 * El total del criterio 4 del #69, con **la misma fórmula que la API, el #43 y el #47**: servicios +
 * repuestos + mano de obra, y `null` cuando no hay nada que sumar.
 *
 * Si el mock sumara distinto, la misma orden mostraría dos números según haya API o no.
 */
export function totalDeOrden(
    servicios: { cantidad: number | null; precioUnitario: number | null }[],
    repuestos: { cantidad: number | null; precioUnitario: number | null }[],
    mecanicos: { horasTrabajadas: number | null; costoHora: number | null }[]
): number | null {
    const conManoObra = mecanicos.filter((item) => costoDeManoObra(item) > 0);

    if (servicios.length === 0 && repuestos.length === 0 && conManoObra.length === 0) {
        return null;
    }

    const sumarLineas = (lineas: { cantidad: number | null; precioUnitario: number | null }[]) =>
        lineas.reduce((total, linea) => total + Number(linea.cantidad ?? 0) * Number(linea.precioUnitario ?? 0), 0);

    return sumarLineas(servicios) + sumarLineas(repuestos) + mecanicos.reduce((total, item) => total + costoDeManoObra(item), 0);
}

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
