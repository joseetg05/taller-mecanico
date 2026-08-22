import { CatalogosDeGarantias, Garantia, PaginaDeGarantias } from '@/types';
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

    crear: (datos) => pedir<Garantia>('/garantias', { method: 'POST', body: JSON.stringify(datos) })
};

/** Descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
