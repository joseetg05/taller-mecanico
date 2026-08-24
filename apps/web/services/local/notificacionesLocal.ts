import { PaginaDeNotificaciones, ResultadoDelBarrido } from '@/types';
import { NotificacionesService } from '../contratos';
import { demora } from './almacen';

/** Más pobre, nunca más permisivo (§11.6): la campana del mock está vacía, no llena de datos falsos. */
export const notificacionesLocal: NotificacionesService = {
    async listar(filtros = {}) {
        return demora<PaginaDeNotificaciones>({
            total: 0,
            pagina: filtros.pagina ?? 1,
            tamanioPagina: filtros.tamanioPagina ?? 25,
            noLeidas: 0,
            notificaciones: []
        });
    },

    async listarTipos() {
        return demora<{ id: number; nombre: string }[]>([]);
    },

    async marcarLeida() {
        return demora({ noLeidas: 0 });
    },

    async marcarTodasLeidas() {
        return demora({ marcadas: 0, noLeidas: 0 });
    },

    async generarPendientes() {
        return demora<ResultadoDelBarrido>({ generadas: 0, clavesFaltantes: [] });
    }
};
