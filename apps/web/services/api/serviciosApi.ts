import { Servicio, ServicioNuevo, CambiosDeServicio } from '@/types';
import { ServiciosService } from '../contratos';
import { pedir } from './cliente';

export const serviciosApi: ServiciosService = {
    listar: () => pedir<Servicio[]>('/servicios'),
    obtener: (id) => pedir<Servicio | null>(`/servicios/${id}`),

    /** #78. Alta general. */
    crear: (datos: ServicioNuevo) => pedir<Servicio>('/servicios', { method: 'POST', body: JSON.stringify(datos) }),

    /** #78. Edición general — nunca lleva `precioBase`. */
    actualizar: (id, cambios: CambiosDeServicio) => pedir<Servicio>(`/servicios/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),

    /** #78. Activar/desactivar. */
    cambiarEstado: (id, activo) => pedir<Servicio>(`/servicios/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado: activo }) }),

    /** #78. Borrado físico. */
    eliminar: (id) => pedir<void>(`/servicios/${id}`, { method: 'DELETE' }),

    /*
     * #79. `PATCH` de un sub-recurso y **no un campo del `PATCH` general**: el precio tiene su propia
     * clave, así que tiene que tener su propia puerta.
     */
    actualizarPrecio: (id, precioBase) => pedir<Servicio>(`/servicios/${id}/precio`, { method: 'PATCH', body: JSON.stringify({ precioBase }) })
};
