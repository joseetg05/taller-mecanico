import { CatalogosDeCitas, Cita, FiltrosDeCitas } from '@/types';
import { CitasService } from '../contratos';
import { pedir } from './cliente';

/** Los filtros como querystring, saltando los que no vinieron. */
const consulta = (filtros: FiltrosDeCitas = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const citasApi: CitasService = {
    listar: (filtros) => pedir<Cita[]>(`/citas${consulta(filtros)}`),
    obtener: (id) => pedir<Cita | null>(`/citas/${id}`),
    crear: (datos) => pedir<Cita>('/citas', { method: 'POST', body: JSON.stringify(datos) }),
    listarCatalogos: (citaId) => pedir<CatalogosDeCitas>(`/citas/catalogos${citaId ? `?citaId=${citaId}` : ''}`)
};
