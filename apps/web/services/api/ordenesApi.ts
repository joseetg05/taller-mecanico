import { CatalogoDeLineasDeOrden, FiltrosDeOrdenes, OrdenDeTrabajo } from '@/types';
import { OrdenesService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: FiltrosDeOrdenes = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const ordenesApi: OrdenesService = {
    listar: (filtros) => pedir<OrdenDeTrabajo[]>(`/ordenes${consulta(filtros)}`),
    obtener: (id) => pedir<OrdenDeTrabajo | null>(`/ordenes/${id}`),

    /*
     * #65. El consecutivo, el estado `'Registrada'` y el primer registro del historial los pone el
     * procedimiento. El cliente **no viaja**: se deriva del vehículo.
     */
    crear: (datos) => pedir<OrdenDeTrabajo>('/ordenes', { method: 'POST', body: JSON.stringify(datos) }),

    /* #68. `catalogos/lineas` y no `lineas`: una ruta de un segmento competiría con `/ordenes/:id`. */
    listarCatalogoDeLineas: () => pedir<CatalogoDeLineasDeOrden>('/ordenes/catalogos/lineas'),

    agregarServicio: (id, linea) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/servicios`, { method: 'POST', body: JSON.stringify(linea) }),
    agregarRepuesto: (id, linea) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/repuestos`, { method: 'POST', body: JSON.stringify(linea) }),
    quitarServicio: (id, lineaId) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/servicios/${lineaId}`, { method: 'DELETE' }),
    quitarRepuesto: (id, lineaId) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/repuestos/${lineaId}`, { method: 'DELETE' })
};
