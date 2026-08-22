import { ConfiguracionDeVentas, DevolucionDeVenta, EstadoDeVenta, FacturaDeVenta, MotivoDeAnulacion, PaginaDeVentas, Venta } from '@/types';
import { VentasService } from '../contratos';
import { pedir } from './cliente';

export const ventasApi: VentasService = {
    listar: (filtros = {}) =>
        pedir<PaginaDeVentas>(
            `/ventas${consulta({
                clienteId: filtros.clienteId,
                vendedorId: filtros.vendedorId,
                estadoVentaId: filtros.estadoVentaId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina
            })}`
        ),

    obtener: (id) => pedir<Venta>(`/ventas/${id}`),

    /* Los ids del catálogo salen del servidor: los del front no son los de la base (§11.5). */
    listarEstados: () => pedir<EstadoDeVenta[]>('/ventas/estados'),

    obtenerConfiguracion: () => pedir<ConfiguracionDeVentas>('/ventas/configuracion'),

    crear: (datos) => pedir<Venta>('/ventas', { method: 'POST', body: JSON.stringify(datos) }),

    agregarLinea: (id, datos) => pedir<Venta>(`/ventas/${id}/lineas`, { method: 'POST', body: JSON.stringify(datos) }),

    /* #102. El PDF es el #109: acá sólo se crea y se muestra. */
    generarComprobante: (ventaId) => pedir<FacturaDeVenta>(`/ventas/${ventaId}/comprobante`, { method: 'POST' }),

    obtenerComprobante: (ventaId) => pedir<FacturaDeVenta | null>(`/ventas/${ventaId}/comprobante`),

    /* #103. La línea completa: la tabla no tiene cantidad. */
    registrarDevolucion: (ventaId, datos) => pedir<Venta>(`/ventas/${ventaId}/devoluciones`, { method: 'POST', body: JSON.stringify(datos) }),

    listarDevoluciones: (ventaId) => pedir<DevolucionDeVenta[]>(`/ventas/${ventaId}/devoluciones`),

    /* #104. Sin bandera de autorización: la concede el permiso de la sesión. */
    anular: (ventaId, motivo) => pedir<Venta>(`/ventas/${ventaId}/anular`, { method: 'PATCH', body: JSON.stringify({ motivo }) }),

    obtenerMotivoAnulacion: (ventaId) => pedir<MotivoDeAnulacion | null>(`/ventas/${ventaId}/motivo-anulacion`)
};

/** Descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
