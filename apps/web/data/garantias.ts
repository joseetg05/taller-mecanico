/* ------------------------------------------------------------------
   Garantías (#114 al #117)
   ------------------------------------------------------------------ */

export const CLAVE_CONSULTAR_GARANTIAS = 'garantias/consultar';
export const CLAVE_REGISTRAR_GARANTIA = 'garantias/registrar';
export const CLAVE_RESOLVER_RECLAMO = 'garantias/resolver';

export const TITULO_GARANTIAS = 'Garantías';
export const TITULO_NUEVA_GARANTIA = 'Registrar garantía';

/** Criterio 5 del #114, literales exactos. */
export const MENSAJE_GARANTIA_REGISTRADA = 'Garantía registrada correctamente.';
export const MENSAJE_GARANTIA_FALLIDA = 'No se pudo registrar la garantía, intente nuevamente.';

/** Criterio 3, literal exacto. La validación de verdad está en el procedimiento. */
export const MENSAJE_VENCIMIENTO_ANTERIOR = 'La fecha de vencimiento no puede ser anterior a la de inicio.';

export const MENSAJE_FALTA_DOCUMENTO = 'Elegí la orden de trabajo o la venta que cubre la garantía.';
export const MENSAJE_FALTA_INICIO = 'Indicá la fecha de inicio.';
export const MENSAJE_SIN_COBERTURAS = 'Elegí al menos un tipo de cobertura.';
export const MENSAJE_CATALOGOS_FALLIDOS = 'No se pudieron cargar los catálogos de garantías.';

/**
 * §2.a del #114 — **«producto o servicio cubierto» no tiene dónde ir.**
 *
 * `Garantias` guarda el **documento** —orden o venta— y la cobertura **por tipo**. No hay `ProductoID`
 * ni `ServicioID`, así que la garantía es del documento con uno o varios tipos de cobertura, que es lo
 * que un taller entrega en papel. El detalle fino va en las observaciones.
 */
export const AVISO_COBERTURA_POR_TIPO =
    'La garantía cubre el documento completo con los tipos que elijas: el esquema no guarda un producto o servicio puntual. Usá las observaciones para precisarlo.';

/** §2.a — sin orden ni venta la garantía quedaría sin cliente, porque `Garantias` no tiene `ClienteID`. */
export const AVISO_DOCUMENTO_OBLIGATORIO =
    'Toda garantía cuelga de una orden de trabajo o de una venta: de ahí sale el cliente.';

/** Criterio 4 — el plazo configurado, en **días**. La columna no aclara la unidad. */
export const avisoDePlazo = (dias: number | null): string =>
    dias
        ? `Si no indicás vencimiento, se calcula sumando ${dias} días a la fecha de inicio.`
        : 'No hay un plazo de garantía configurado: la fecha de vencimiento es obligatoria.';

/* ------------------------------------------------------------------
   #115 — la consulta de garantías
   ------------------------------------------------------------------ */

/** Criterio 5, literal exacto. */
export const MENSAJE_GARANTIAS_FALLIDAS = 'No se pudieron cargar las garantías, intente nuevamente.';

export const MENSAJE_SIN_GARANTIAS = 'Todavía no hay garantías registradas.';
export const MENSAJE_SIN_GARANTIAS_FILTRADAS = 'Ninguna garantía coincide con los filtros.';

export const ETIQUETA_SOLO_POR_VENCER = 'Sólo por vencer';
export const ETIQUETA_NOTIFICAR = 'Generar avisos de vencimiento';
export const MENSAJE_AVISOS_FALLIDOS = 'No se pudieron generar los avisos.';
export const avisoDeGenerados = (cantidad: number): string =>
    cantidad > 0 ? `Se generaron ${cantidad} avisos de vencimiento.` : 'No había avisos nuevos que generar.';

/**
 * §2.a del #115 — **el vehículo queda vacío en las garantías de venta**, y eso es correcto.
 *
 * El vehículo sale por la orden de trabajo; una venta de mostrador no tiene ninguno. Se muestra un guion,
 * no «null», y la pantalla explica por qué.
 */
export const AVISO_VEHICULO_SOLO_EN_ORDENES = 'Las garantías que cuelgan de una venta no tienen vehículo: el vehículo sale de la orden de trabajo.';

/**
 * §2.c del #115 — **la vigencia se calcula, el estado guardado puede estar viejo.**
 *
 * Nada actualiza `EstadosGarantias` cuando pasa la fecha, así que la columna «vigencia» se compara contra
 * la fecha del taller en cada consulta. Cuando el estado guardado no coincide, se muestran los dos.
 */
export const AVISO_ESTADO_CALCULADO = 'La vigencia se calcula con la fecha de vencimiento: el estado guardado no se actualiza solo al vencer.';

/** §2.b — la notificación **no** se genera al abrir la pantalla. */
export const AVISO_AVISOS_APARTE =
    'Los avisos de vencimiento se generan con el botón o por proceso diario, no al abrir la pantalla: si no, cada recarga duplicaría la campana.';

/** Las tres vigencias tienen color propio; el `Tag` de PrimeReact espera una severidad. */
export const severidadDeVigencia = (vigencia: string): 'success' | 'warning' | 'danger' | 'info' => {
    if (vigencia === 'Vencida') {
        return 'danger';
    }

    if (vigencia === 'Por vencer') {
        return 'warning';
    }

    /* `Tag` no acepta `secondary`: la anulada va en `info`, que es la neutra del design system. */
    return vigencia === 'Anulada' ? 'info' : 'success';
};

/* ------------------------------------------------------------------
   #116 — el reclamo de garantía
   ------------------------------------------------------------------ */

export const TITULO_NUEVO_RECLAMO = 'Registrar reclamo';
export const TITULO_RECLAMOS = 'Reclamos';
export const ETIQUETA_RECLAMAR = 'Reclamar';

/** Criterio 2, literal exacto. El servidor devuelve **el mismo texto**. */
export const MENSAJE_GARANTIA_VENCIDA = 'La garantía está vencida. ¿Desea registrar el reclamo de todos modos?';
/** Criterio 3, literal exacto. */
export const MENSAJE_SIN_DESCRIPCION = 'Debe describir el problema reportado.';
/** Criterio 5, literal exacto. */
export const MENSAJE_RECLAMO_FALLIDO = 'No se pudo registrar el reclamo, intente nuevamente.';

export const MENSAJE_RECLAMO_REGISTRADO = 'Reclamo registrado correctamente.';
export const MENSAJE_SIN_RECLAMOS = 'Esta garantía no tiene reclamos.';

/** El largo real de `ReclamosGarantias.DescripcionProblema`, medido en `sys.columns`. */
export const LARGO_DESCRIPCION_PROBLEMA = 300;

/** Criterio 4 — quién recibe el aviso. */
export const AVISO_NOTIFICA_A_RESOLUTORES =
    'Al registrarlo, se avisa a los usuarios que pueden resolver reclamos. Si nadie tiene ese permiso, el reclamo se guarda igual.';

export const severidadDeEstadoReclamo = (estado: string | null): 'success' | 'warning' | 'danger' | 'info' => {
    if (estado === 'Procede') {
        return 'success';
    }

    if (estado === 'No procede') {
        return 'danger';
    }

    return estado === 'Pendiente' ? 'warning' : 'info';
};

/* ------------------------------------------------------------------
   #117 — resolver el reclamo
   ------------------------------------------------------------------ */

export const TITULO_RESOLVER = 'Resolver reclamo';
export const ETIQUETA_RESOLVER = 'Resolver';

/** Criterio 4, literal exacto. */
export const MENSAJE_RECLAMO_RESUELTO = 'Reclamo resuelto correctamente.';
/** Criterio 5, literal exacto. */
export const MENSAJE_RESOLUCION_FALLIDA = 'No se pudo resolver el reclamo, intente nuevamente.';

export const MENSAJE_SIN_RESOLUCION = 'Debe describir la resolución del reclamo.';
export const MENSAJE_FALTA_RESULTADO = 'Debe indicar si el reclamo procede o no procede.';

/** El largo real de `ReclamosGarantias.Resolucion`, medido en `sys.columns`. */
export const LARGO_RESOLUCION = 300;

/**
 * §2.d del #117 — **quién resolvió queda sólo en la bitácora.**
 *
 * `ReclamosGarantias` no tiene `UsuarioResuelveID`; sólo `UsuarioRegistroID`, que es quien **abrió** el
 * reclamo. Pisarlo sería borrar un dato. Por eso ese registro de bitácora es obligatorio y transaccional.
 */
export const AVISO_USUARIO_EN_BITACORA = 'Quién resolvió el reclamo queda registrado en la bitácora: la tabla de reclamos no tiene esa columna.';

/**
 * §2.b del #117 — la orden de garantía **no tiene marca de «sin costo»**.
 *
 * Nace sin líneas, así que su total es cero, y reusa la cotización de la orden original porque
 * `OrdenesTrabajo.CotizacionID` es `NOT NULL`. La razón por la que no se cobra vive en las observaciones
 * y en la bitácora, no en una columna: sin ella, el reporte «cuánto costó la garantía» no se puede hacer.
 */
export const AVISO_ORDEN_SIN_COSTO =
    'La orden de garantía nace sin líneas —total cero— y reusa la cotización de la orden original: el esquema no tiene una marca de «sin costo».';

/** §2.b — una garantía de venta no tiene vehículo, y una orden lo exige. */
export const AVISO_SIN_ORDEN_DE_ORIGEN = 'Esta garantía cubre una venta: no hay vehículo ni cotización, así que no se puede generar la orden de garantía.';
