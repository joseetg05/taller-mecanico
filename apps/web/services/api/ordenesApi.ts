import { CambioDeEstadoDeOrden, EstadoDeOrden, FiltrosDeOrdenes, OrdenDeTrabajo } from '@/types';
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

    /* #71. `catalogos/estados` y no `estados`: una ruta de un segmento competiría con `/ordenes/:id`. */
    listarEstados: () => pedir<EstadoDeOrden[]>('/ordenes/catalogos/estados'),
    listarHistorial: (id) => pedir<CambioDeEstadoDeOrden[]>(`/ordenes/${id}/historial`),

    /* `PATCH`: es la edición de un campo con reglas. Aprobar y entregar son `POST` de acción. */
    cambiarEstado: (id, datos) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/estado`, { method: 'PATCH', body: JSON.stringify(datos) })
};
