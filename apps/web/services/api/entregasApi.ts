import { ContextoDeEntrega, EntregaDeVehiculo, PendienteDeOrden } from '@/types';
import { EntregasService } from '../contratos';
import { pedir } from './cliente';

export const entregasApi: EntregasService = {
    obtenerContexto: (ordenTrabajoId) => pedir<ContextoDeEntrega>(`/ordenes/${ordenTrabajoId}/entrega/contexto`),
    obtenerPorOrden: (ordenTrabajoId) => pedir<EntregaDeVehiculo | null>(`/ordenes/${ordenTrabajoId}/entrega`),

    /* `POST` de acción, como aprobar (#66): es un hecho del negocio, no la edición de un campo. */
    registrar: (ordenTrabajoId, datos) => pedir<EntregaDeVehiculo>(`/ordenes/${ordenTrabajoId}/entrega`, { method: 'POST', body: JSON.stringify(datos) }),

    /* #77. Los pendientes son información: piden `ordenes/consultar`, no la clave de autorización. */
    listarPendientes: (ordenTrabajoId) => pedir<PendienteDeOrden[]>(`/ordenes/${ordenTrabajoId}/pendientes`),

    autorizarConPendientes: (ordenTrabajoId, datos) =>
        pedir<EntregaDeVehiculo>(`/ordenes/${ordenTrabajoId}/entrega/autorizar`, { method: 'POST', body: JSON.stringify(datos) })
};
