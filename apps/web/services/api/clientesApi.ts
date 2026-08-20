import { Cliente } from '@/types';
import { ClientesService } from '../contratos';
import { pedir } from './cliente';

export const clientesApi: ClientesService = {
    listar: () => pedir<Cliente[]>('/clientes'),
    obtener: (id) => pedir<Cliente | null>(`/clientes/${id}`),
    crear: (datos) => pedir<Cliente>('/clientes', { method: 'POST', body: JSON.stringify(datos) })
};
