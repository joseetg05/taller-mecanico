import { Diagnostico, FiltrosDeDiagnosticos } from '@/types';
import { DiagnosticosService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: FiltrosDeDiagnosticos = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const diagnosticosApi: DiagnosticosService = {
    listar: (filtros) => pedir<Diagnostico[]>(`/diagnosticos${consulta(filtros)}`),
    obtener: (id) => pedir<Diagnostico | null>(`/diagnosticos/${id}`),
    crear: (datos) => pedir<Diagnostico>('/diagnosticos', { method: 'POST', body: JSON.stringify(datos) })
};
