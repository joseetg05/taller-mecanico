import { CatalogosDeGarantias, ContextoDeOrdenDeGarantia, Garantia, PaginaDeGarantias, ReclamoDeGarantia, ResolucionDeReclamo } from '@/types';
import { GarantiasService } from '../contratos';
import { pedir } from './cliente';

export const garantiasApi: GarantiasService = {
    listarCatalogos: () => pedir<CatalogosDeGarantias>('/garantias/catalogos'),

    listar: (filtros = {}) =>
        pedir<PaginaDeGarantias>(
            `/garantias${consulta({
                estadoGarantiaId: filtros.estadoGarantiaId,
                clienteId: filtros.clienteId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                soloPorVencer: filtros.soloPorVencer ? 'true' : undefined,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina
            })}`
        ),

    notificarProximasAVencer: () => pedir<{ generadas: number }>('/garantias/notificar-por-vencer', { method: 'POST' }),

    obtener: (id) => pedir<Garantia>(`/garantias/${id}`),

    crear: (datos) => pedir<Garantia>('/garantias', { method: 'POST', body: JSON.stringify(datos) }),

    /* #116. */
    listarEstadosDeReclamo: () => pedir<{ id: number; nombre: string }[]>('/garantias/reclamos/estados'),

    listarReclamos: (garantiaId) => pedir<ReclamoDeGarantia[]>(`/garantias/${garantiaId}/reclamos`),

    crearReclamo: (datos) => pedir<ReclamoDeGarantia>('/garantias/reclamos', { method: 'POST', body: JSON.stringify(datos) }),

    /* #117. */
    obtenerContextoDeOrden: (reclamoId) => pedir<ContextoDeOrdenDeGarantia>(`/garantias/reclamos/${reclamoId}/contexto-orden`),

    resolverReclamo: (reclamoId, datos) =>
        pedir<ResolucionDeReclamo>(`/garantias/reclamos/${reclamoId}/resolver`, { method: 'PATCH', body: JSON.stringify(datos) })
};

/** Descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
