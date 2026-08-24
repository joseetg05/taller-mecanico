import { PaginaDeNotificaciones, ResultadoDelBarrido } from '@/types';
import { NotificacionesService } from '../contratos';
import { pedir } from './cliente';

export const notificacionesApi: NotificacionesService = {
    listar: (filtros = {}) => {
        const partes = Object.entries({
            soloNoLeidas: filtros.soloNoLeidas ? 'true' : undefined,
            tipoNotificacionId: filtros.tipoNotificacionId,
            pagina: filtros.pagina,
            tamanioPagina: filtros.tamanioPagina
        })
            .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
            .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

        return pedir<PaginaDeNotificaciones>(`/notificaciones${partes.length > 0 ? `?${partes.join('&')}` : ''}`);
    },

    listarTipos: () => pedir<{ id: number; nombre: string }[]>('/notificaciones/tipos'),

    marcarLeida: (id) => pedir<{ noLeidas: number }>(`/notificaciones/${id}/leida`, { method: 'PATCH' }),

    marcarTodasLeidas: () => pedir<{ marcadas: number; noLeidas: number }>('/notificaciones/leidas', { method: 'PATCH' }),

    generarPendientes: () => pedir<ResultadoDelBarrido>('/notificaciones/generar', { method: 'POST' })
};
