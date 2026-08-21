import { Servicio } from '@/types';
import { ServiciosService } from '../contratos';
import { pedir } from './cliente';

export const serviciosApi: ServiciosService = {
    listar: () => pedir<Servicio[]>('/servicios'),
    obtener: (id) => pedir<Servicio | null>(`/servicios/${id}`),

    /*
     * #79. `PATCH` de un sub-recurso y **no un campo del `PATCH` general**: el precio tiene su propia
     * clave, así que tiene que tener su propia puerta.
     */
    actualizarPrecio: (id, precioBase) => pedir<Servicio>(`/servicios/${id}/precio`, { method: 'PATCH', body: JSON.stringify({ precioBase }) })
};
