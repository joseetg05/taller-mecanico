import { PrecargaDeCotizacion, RepuestoDeCotizacionNuevo, ServicioDeCotizacionNuevo } from '@/types';

/**
 * Reglas y literales del módulo de cotizaciones (#60 a #64).
 *
 * Todo lo que la pantalla y el mock necesitan saber vive acá, para que no se copie el mismo número
 * en dos lados. **Las reglas son las mismas que los procedimientos**: si el mock fuera más
 * permisivo, la pantalla parecería andar sin API y fallaría con ella.
 */

/** Criterio 4 del #60, literal exacto. */
export const MENSAJE_ALTA_EXITOSA = 'Cotización generada correctamente.';

export const MENSAJE_ALTA_FALLIDA = 'No se pudo generar la cotización, intente nuevamente.';

/** Criterio 5 del #60, literal exacto: el prefijo que el procedimiento completa con el estado. */
export const MENSAJE_SOLO_APROBADO = 'Solo se puede cotizar un diagnóstico aprobado.';

/** Criterio 3 del #58, que se aplica acá. */
export const MENSAJE_NO_COTIZABLE = 'No se puede cotizar un diagnóstico rechazado.';

export const MENSAJE_COTIZACION_INEXISTENTE = 'La cotización no existe.';

export const MENSAJE_SIN_LINEAS = 'Agregue al menos un servicio o un repuesto a la cotización.';

export const MENSAJE_DESCUENTO_MAYOR_QUE_TOTAL = 'El descuento no puede ser mayor que el total del documento.';

/** La clave del criterio 3. Se mira sobre **el usuario que opera**, no sobre un supervisor aparte. */
export const CLAVE_APLICAR_DESCUENTO = 'cotizaciones/aplicar-descuento';

/** El estado con el que nace, igual que el procedimiento. */
export const ESTADO_INICIAL = 'Pendiente';

/** El plazo por omisión del vencimiento, en días. El mismo número que el procedimiento. */
export const DIAS_DE_VIGENCIA = 15;

/**
 * Los cinco estados que siembra `sp_Cotizaciones_SembrarCatalogos`, con el mismo orden y los mismos
 * nombres. El mock los usa como catálogo y la pantalla para el filtro.
 */
export const ESTADOS_DE_COTIZACION = [
    { id: 1, nombre: 'Pendiente' },
    { id: 2, nombre: 'Enviada' },
    { id: 3, nombre: 'Aprobada' },
    { id: 4, nombre: 'Rechazada' },
    { id: 5, nombre: 'Vencida' }
];

/**
 * El porcentaje de impuesto que usa el mock para todas las líneas.
 *
 * Contra la API cada servicio y cada producto trae **el suyo** del catálogo `Impuestos`; el mock no
 * tiene ese catálogo, así que usa el único que la base trae sembrado —el IVA del 13 %— y lo dice
 * acá en vez de esconderlo en el cálculo. La consecuencia es que **el mock no muestra la diferencia
 * entre una línea exenta y una gravada**; contra la API sí.
 */
export const PORCENTAJE_IMPUESTO_MOCK = 13;

/** El límite de descuento del mock: el mismo valor que `ConfiguracionesGenerales` trae sembrado. */
export const LIMITE_DESCUENTOS = 10;

/** Los estados en los que una cotización puede estar «vencida de hecho» aunque nadie la marcara. */
const ESTADOS_VENCIBLES = ['pendiente', 'enviada'];

export const estaVencida = (fechaVencimiento: string | null, estado: string | null, ahora = new Date()): boolean =>
    Boolean(fechaVencimiento) && new Date(fechaVencimiento as string) < ahora && ESTADOS_VENCIBLES.includes((estado ?? '').toLowerCase());

/** El mensaje del criterio 3, con el porcentaje y el límite medidos: igual que el procedimiento. */
export const mensajeDescuentoNoAutorizado = (porcentaje: number, limite: number): string =>
    `El descuento de ${porcentaje.toFixed(2)} supera el límite configurado de ${limite.toFixed(2)}. Requiere autorización de un usuario con el permiso de aplicar descuentos.`;

/** Una línea cualquiera, para calcular sin repetir el cálculo dos veces. */
interface LineaCalculable {
    monto: number;
    porcentajeImpuesto: number;
}

/**
 * Los totales del criterio 2, con **el impuesto por línea**.
 *
 * Es el mismo cálculo que `sp_Cotizaciones_Recalcular`: un repuesto exento y uno gravado en la misma
 * cotización dan impuestos distintos, y un porcentaje único sobre el subtotal los mezclaría.
 *
 * **El descuento se resta después de los impuestos** y se aplica al total, no al subtotal:
 * descontar antes bajaría el impuesto, que es una decisión fiscal que no toma el software.
 *
 * La pantalla lo usa para mostrar los totales **en vivo**, pero el número que vale es el que
 * devuelve el servidor: acá se calcula para que el usuario vea lo que va a guardar, no para
 * mandarlo.
 */
export function calcularTotales(lineas: LineaCalculable[], descuentos = 0) {
    const subtotal = lineas.reduce((suma, linea) => suma + linea.monto, 0);
    const impuestos = lineas.reduce((suma, linea) => suma + (linea.monto * linea.porcentajeImpuesto) / 100, 0);
    const redondear = (valor: number) => Math.round(valor * 100) / 100;

    return {
        subtotal: redondear(subtotal),
        impuestos: redondear(impuestos),
        descuentos: redondear(descuentos),
        total: redondear(subtotal + impuestos - descuentos)
    };
}

/** El porcentaje que representa un descuento sobre subtotal + impuestos. Cero base, cero por ciento. */
export const porcentajeDeDescuento = (descuentos: number, base: number): number => (base > 0 ? (descuentos * 100) / base : 0);

/**
 * Las líneas calculables de un formulario en edición, uniendo lo que la pantalla tiene cargado con
 * los porcentajes de impuesto que trajo la precarga.
 *
 * El impuesto **no se guarda en la línea** —la base no tiene esa columna—, así que para mostrar el
 * total en vivo hay que ir a buscarlo a la precarga. El servidor lo resuelve con un `JOIN` al
 * catálogo; acá se hace con el dato que ya vino.
 */
export function lineasCalculables(precarga: PrecargaDeCotizacion | null, servicios: ServicioDeCotizacionNuevo[], repuestos: RepuestoDeCotizacionNuevo[]): LineaCalculable[] {
    const impuestoDeServicio = (id: number) => precarga?.servicios.find((item) => item.servicioId === id)?.porcentajeImpuesto ?? 0;
    const impuestoDeRepuesto = (id: number) => precarga?.repuestos.find((item) => item.productoId === id)?.porcentajeImpuesto ?? 0;

    return [
        ...servicios.map((linea) => ({ monto: Number(linea.costoManoObra) || 0, porcentajeImpuesto: impuestoDeServicio(linea.servicioId) ?? 0 })),
        ...repuestos.map((linea) => ({ monto: (Number(linea.cantidad) || 0) * (Number(linea.precioUnitario) || 0), porcentajeImpuesto: impuestoDeRepuesto(linea.productoId) ?? 0 }))
    ];
}

/** El consecutivo `COT-<año>-<4 dígitos>`, con el mismo formato que el procedimiento. */
export function siguienteCodigo(codigos: string[], anio = new Date().getFullYear()): string {
    const prefijo = `COT-${anio}-`;
    const maximo = codigos
        .filter((codigo) => codigo.startsWith(prefijo))
        .map((codigo) => Number(codigo.slice(prefijo.length)))
        .filter((numero) => Number.isFinite(numero))
        .reduce((mayor, numero) => Math.max(mayor, numero), 0);

    return `${prefijo}${String(maximo + 1).padStart(4, '0')}`;
}

/** La fecha de vencimiento por omisión, con el mismo plazo que el procedimiento. */
export function vencimientoPorOmision(desde = new Date()): string {
    const fecha = new Date(desde);
    fecha.setDate(fecha.getDate() + DIAS_DE_VIGENCIA);

    return fecha.toISOString();
}

/* --- Literales de la pantalla (#60) --- */

export const MENSAJE_SIN_COTIZACIONES = 'Todavía no hay cotizaciones registradas.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron cotizaciones con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las cotizaciones, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de cotizaciones.';
export const MENSAJE_PRECARGA_FALLIDA = 'No se pudo precargar el diagnóstico, intente nuevamente.';
export const MENSAJE_SIN_DIAGNOSTICOS_APROBADOS = 'No hay diagnósticos aprobados pendientes de cotizar.';
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';

export const SIN_SERVICIOS = 'Sin mano de obra en la cotización.';
export const SIN_REPUESTOS = 'Sin repuestos en la cotización.';

/**
 * El aviso del criterio 3, **antes** de guardar: la pantalla ya sabe el límite porque la precarga se
 * lo trajo, así que puede avisar mientras el usuario escribe en vez de esperar el 409.
 *
 * El rechazo real sigue siendo del servidor: esconder el aviso no autoriza nada.
 */
export const avisoDeLimite = (porcentaje: number, limite: number, autorizado: boolean): string =>
    autorizado
        ? `El descuento es del ${porcentaje.toFixed(2)} % y supera el límite del ${limite.toFixed(2)} %. Su usuario tiene el permiso para autorizarlo.`
        : `El descuento es del ${porcentaje.toFixed(2)} % y supera el límite del ${limite.toFixed(2)} %. Requiere autorización de un usuario con el permiso de aplicar descuentos.`;

/** Los precios de la precarga son **del catálogo de hoy**; al guardar quedan congelados. */
export const AVISO_PRECIOS_SE_CONGELAN = 'Los precios se toman del catálogo vigente y quedan fijos en la cotización: si el catálogo cambia después, esta cotización no cambia.';

export const severidadDeEstado = (estado: string | null): 'success' | 'info' | 'warning' | 'danger' | null => {
    switch ((estado ?? '').toLowerCase()) {
        case 'aprobada':
            return 'success';
        case 'enviada':
            return 'info';
        case 'pendiente':
            return 'warning';
        case 'rechazada':
        case 'vencida':
            return 'danger';
        default:
            return null;
    }
};

/* --- #61: modificar y enviar --- */

/** Criterio 4 del #61, literal exacto. */
export const MENSAJE_NO_MODIFICABLE = 'No se puede modificar una cotización ya resuelta.';

export const MENSAJE_ACTUALIZACION_EXITOSA = 'Cotización actualizada correctamente.';
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar la cotización, intente nuevamente.';

/** Criterio 3 del #61, literal exacto. */
export const MENSAJE_ENVIADA = 'Cotización enviada al cliente.';

/** Criterio 5 del #61, literal exacto. */
export const MENSAJE_ENVIO_FALLIDO = 'No se pudo enviar la cotización, intente nuevamente.';

export const CONFIRMAR_ENVIO = '¿Enviar la cotización al cliente?';
/**
 * El detalle de la confirmación **dice lo que el sistema hace y lo que no**: cambia el estado y deja
 * el registro. No manda un correo, y hacer creer lo contrario sería peor que no tener el botón.
 */
export const DETALLE_ENVIO = 'Queda en estado Enviada y se registra la fecha de envío. El sistema no envía correos: la cotización se le hace llegar al cliente por el medio de siempre.';

/**
 * Los estados en los que la cotización se puede editar y enviar (criterio 1).
 *
 * `'Pendiente'` **es el borrador**: el #60 sembró el catálogo con ese nombre y el documento del #61
 * hablaba de `'Borrador'`. Ver `docs/DUDAS-41-65.md`.
 */
const ESTADOS_EDITABLES = ['pendiente', 'enviada'];

/** La misma regla que `sp_Cotizaciones_ValidarEditable`. El botón es cortesía; el servidor decide. */
export const esEditable = (estado: string | null, usuarioResuelveId: number | null): boolean =>
    usuarioResuelveId === null && ESTADOS_EDITABLES.includes((estado ?? '').toLowerCase());
