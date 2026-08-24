/**
 * El mapa `TablaReferencia` -> ruta del front (#119, criterio 3, y #120, criterio 5).
 *
 * **Es el mismo mapa que la campana**: si divergen, el correo y la campana llevan a lugares distintos.
 * Vive duplicado en `apps/web/data/notificaciones.ts` porque los dos lados no comparten código; los dos
 * archivos se apuntan mutuamente en un comentario para que un cambio no se haga en uno solo.
 *
 * Una tabla sin pantalla propia devuelve `null` y el correo sale **sin enlace**, no con una URL rota.
 */
const RUTAS: Record<string, string> = {
    Facturas: '/facturas',
    OrdenesTrabajo: '/ordenes',
    Cotizaciones: '/cotizaciones',
    Citas: '/citas',
    Compras: '/compras',
    Productos: '/productos',
    Garantias: '/garantias',
    ReclamosGarantias: '/garantias'
};

export const rutaDeLaReferencia = (tabla: string | null, registroId: number | null): string | null => {
    if (!tabla || !registroId) {
        return null;
    }

    return RUTAS[tabla] ?? null;
};
