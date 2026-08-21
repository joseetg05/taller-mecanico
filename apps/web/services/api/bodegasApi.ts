import { Bodega } from '@/types';
import { BodegasService } from '../contratos';
import { pedir } from './cliente';

export const bodegasApi: BodegasService = {
    listar: () => pedir<Bodega[]>('/inventario/bodegas'),
    obtener: (id) => pedir<Bodega | null>(`/inventario/bodegas/${id}`),
    crear: (datos) => pedir<Bodega>('/inventario/bodegas', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Bodega>(`/inventario/bodegas/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),

    /* Endpoint aparte: el estado tiene la regla del criterio 3, así que su propio camino. */
    cambiarEstado: (id, activo) => pedir<Bodega>(`/inventario/bodegas/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) })
};
