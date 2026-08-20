import { Cliente } from '@/types';
import { ClientesService } from '../contratos';
import { pedir } from './cliente';

/**
 * El estado va por su propio endpoint y no por el PATCH general: la API los separó en la
 * #41 —`sp_Clientes_CambiarEstado` sólo puede tocar `Estado`— y el PATCH general responde
 * 400 si le llega `activo`. Un solo camino para cada cosa.
 */
export const clientesApi: ClientesService = {
    listar: () => pedir<Cliente[]>('/clientes'),
    obtener: (id) => pedir<Cliente | null>(`/clientes/${id}`),
    crear: (datos) => pedir<Cliente>('/clientes', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Cliente>(`/clientes/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<Cliente>(`/clientes/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    // 204 sin cuerpo: `pedir` ya devuelve undefined en ese caso.
    eliminar: (id) => pedir<void>(`/clientes/${id}`, { method: 'DELETE' })
};
