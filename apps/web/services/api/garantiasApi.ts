import { CatalogosDeGarantias, Garantia } from '@/types';
import { GarantiasService } from '../contratos';
import { pedir } from './cliente';

export const garantiasApi: GarantiasService = {
    listarCatalogos: () => pedir<CatalogosDeGarantias>('/garantias/catalogos'),

    obtener: (id) => pedir<Garantia>(`/garantias/${id}`),

    crear: (datos) => pedir<Garantia>('/garantias', { method: 'POST', body: JSON.stringify(datos) })
};
