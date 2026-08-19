import { Usuario } from '@/types';
import { UsuariosService } from '../contratos';
import { pedir } from './cliente';

export const usuariosApi: UsuariosService = {
    listar: () => pedir<Usuario[]>('/usuarios'),
    obtener: (id) => pedir<Usuario | null>(`/usuarios/${id}`),
    crear: (datos) => pedir<Usuario>('/usuarios', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Usuario>(`/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    // Endpoint propio: va por `sp_Usuarios_CambiarEstado`, que sólo puede tocar `Estado`.
    cambiarEstado: (id, activo) => pedir<Usuario>(`/usuarios/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    eliminar: (id) => pedir<void>(`/usuarios/${id}`, { method: 'DELETE' })
};
