import { ConfiguracionDeVentas, EstadoDeVenta, Venta } from '@/types';
import { VentasService } from '../contratos';
import { pedir } from './cliente';

export const ventasApi: VentasService = {
    listar: () => pedir<Venta[]>('/ventas'),

    obtener: (id) => pedir<Venta>(`/ventas/${id}`),

    /* Los ids del catálogo salen del servidor: los del front no son los de la base (§11.5). */
    listarEstados: () => pedir<EstadoDeVenta[]>('/ventas/estados'),

    obtenerConfiguracion: () => pedir<ConfiguracionDeVentas>('/ventas/configuracion'),

    crear: (datos) => pedir<Venta>('/ventas', { method: 'POST', body: JSON.stringify(datos) }),

    agregarLinea: (id, datos) => pedir<Venta>(`/ventas/${id}/lineas`, { method: 'POST', body: JSON.stringify(datos) })
};
