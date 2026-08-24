/* ------------------------------------------------------------------
   Notificaciones (#118 al #120)
   ------------------------------------------------------------------ */

export const TITULO_NOTIFICACIONES = 'Notificaciones';

/** Criterio 4 del #119, literal exacto. */
export const MENSAJE_SIN_NOTIFICACIONES = 'No tenés notificaciones pendientes.';

export const MENSAJE_NOTIFICACIONES_FALLIDAS = 'No se pudieron cargar las notificaciones.';
export const MENSAJE_MARCADA_FALLIDA = 'No se pudo marcar la notificación como leída.';

/** Criterio 5 del #119: pide confirmación. */
export const CONFIRMAR_MARCAR_TODAS = '¿Marcar todas tus notificaciones como leídas?';
export const ETIQUETA_MARCAR_TODAS = 'Marcar todas como leídas';
export const ETIQUETA_SOLO_NO_LEIDAS = 'Sólo no leídas';

/**
 * Criterio 3 del #119 — a dónde lleva cada notificación.
 *
 * El destino se arma con `TablaReferencia` y `RegistroReferenciaID`, que el #118 llena. **Una tabla sin
 * pantalla propia no navega**: se devuelve `null` y la fila no se vuelve un enlace muerto.
 */
export const rutaDeLaReferencia = (tabla: string | null, registroId: number | null): string | null => {
    if (!tabla || !registroId) {
        return null;
    }

    const rutas: Record<string, string> = {
        Facturas: '/facturas',
        OrdenesTrabajo: '/ordenes',
        Cotizaciones: '/cotizaciones',
        Citas: '/citas',
        Compras: '/compras',
        Productos: '/productos',
        Garantias: '/garantias',
        ReclamosGarantias: '/garantias'
    };

    return rutas[tabla] ?? null;
};

/** El barrido lo dispara alguien: **no hay tarea programada** que lo llame sola (#118). */
export const AVISO_BARRIDO_MANUAL =
    'Los avisos automáticos se generan cuando alguien dispara el barrido: todavía no hay una tarea programada.';
