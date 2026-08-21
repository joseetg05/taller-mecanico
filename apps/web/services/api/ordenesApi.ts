import { FiltrosDeOrdenes, MecanicoAsignable, OrdenDeTrabajo } from '@/types';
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

    /* #67. `catalogos/mecanicos` y no `mecanicos`: una ruta de un segmento competiría con `/ordenes/:id`. */
    listarMecanicosAsignables: (ordenTrabajoId) =>
        pedir<MecanicoAsignable[]>(`/ordenes/catalogos/mecanicos${ordenTrabajoId ? `?ordenTrabajoId=${ordenTrabajoId}` : ''}`),

    asignarMecanicos: (id, empleadoIds) =>
        pedir<OrdenDeTrabajo>(`/ordenes/${id}/mecanicos`, {
            method: 'PATCH',
            body: JSON.stringify({ mecanicos: empleadoIds.map((empleadoId) => ({ empleadoId })) })
        }),

    /* La confirmación viaja en la petición, no se queda en la pantalla: un `curl` la evadiría. */
    quitarMecanico: (id, empleadoId, confirmado = false) =>
        pedir<OrdenDeTrabajo>(`/ordenes/${id}/mecanicos/${empleadoId}${confirmado ? '?confirmar=true' : ''}`, { method: 'DELETE' })
};
