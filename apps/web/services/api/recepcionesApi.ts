import { FiltrosDeRecepciones, Recepcion, UltimoKilometraje } from '@/types';
import { RecepcionesService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: FiltrosDeRecepciones = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const recepcionesApi: RecepcionesService = {
    listar: (filtros) => pedir<Recepcion[]>(`/recepciones${consulta(filtros)}`),
    obtener: (id) => pedir<Recepcion | null>(`/recepciones/${id}`),
    crear: (datos) => pedir<Recepcion>('/recepciones', { method: 'POST', body: JSON.stringify(datos) }),
    ultimoKilometraje: (vehiculoId) => pedir<UltimoKilometraje>(`/recepciones/ultimo-kilometraje/${vehiculoId}`)
};
