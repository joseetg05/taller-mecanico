import { Rol } from '@/types';
import { RolesService } from '../contratos';
import { pedir } from './cliente';

export const rolesApi: RolesService = {
    listar: () => pedir<Rol[]>('/roles'),
    obtener: (id) => pedir<Rol | null>(`/roles/${id}`),
    crear: (datos) => pedir<Rol>('/roles', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Rol>(`/roles/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<Rol>(`/roles/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    eliminar: (id) => pedir<void>(`/roles/${id}`, { method: 'DELETE' })
};
