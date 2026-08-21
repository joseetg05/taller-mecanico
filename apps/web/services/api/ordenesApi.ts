import { FiltrosDeOrdenes, OrdenDeTrabajo } from '@/types';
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

    /*
     * #70. Sin cuerpo: la autorización del criterio 2 la resuelve el servidor con los permisos de la
     * sesión, y qué líneas faltan lo deriva el procedimiento de los movimientos ya registrados.
     */
    consumirRepuestos: (id) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/consumos`, { method: 'POST' })
};
