import { DatosDelTaller, EstadoDeFactura, Factura } from '@/types';
import { FacturasService } from '../contratos';
import { pedir } from './cliente';

export const facturasApi: FacturasService = {
    listar: () => pedir<Factura[]>('/facturas'),

    obtener: (id) => pedir<Factura>(`/facturas/${id}`),

    listarEstados: () => pedir<EstadoDeFactura[]>('/facturas/estados'),

    /* Los datos del taller y el límite salen del servidor, no de una constante (§11.5). */
    obtenerDatosDelTaller: () => pedir<DatosDelTaller>('/facturas/datos-taller'),

    crear: (datos) => pedir<Factura>('/facturas', { method: 'POST', body: JSON.stringify(datos) }),

    agregarProducto: (id, datos) => pedir<Factura>(`/facturas/${id}/productos`, { method: 'POST', body: JSON.stringify(datos) }),

    agregarServicio: (id, datos) => pedir<Factura>(`/facturas/${id}/servicios`, { method: 'POST', body: JSON.stringify(datos) })
};
