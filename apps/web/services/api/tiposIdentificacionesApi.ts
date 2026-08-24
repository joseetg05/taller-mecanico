import { TipoIdentificacion, TipoIdentificacionNuevo } from '@/types';
import { TiposIdentificacionesService } from '../contratos';
import { pedir } from './cliente';

export const tiposIdentificacionesApi: TiposIdentificacionesService = {
    listar: () => pedir<TipoIdentificacion[]>('/tipos-identificaciones'),
    obtener: (id) => pedir<TipoIdentificacion | null>(`/tipos-identificaciones/${id}`),
    crear: (datos) => pedir<TipoIdentificacion>('/tipos-identificaciones', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<TipoIdentificacion>(`/tipos-identificaciones/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<TipoIdentificacion>(`/tipos-identificaciones/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    eliminar: (id) => pedir<void>(`/tipos-identificaciones/${id}`, { method: 'DELETE' })
};
