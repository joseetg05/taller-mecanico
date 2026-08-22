import { DatosDelTaller, EstadoDeFactura, Factura, FacturaParaImpresion, MotivoDeAnulacionFactura, PaginaDeFacturas } from '@/types';
import { FacturasService } from '../contratos';
import { pedir } from './cliente';

export const facturasApi: FacturasService = {
    listar: (filtros = {}) =>
        pedir<PaginaDeFacturas>(
            `/facturas${consulta({
                clienteId: filtros.clienteId,
                estadoFacturaId: filtros.estadoFacturaId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                soloConSaldo: filtros.soloConSaldo ? 'true' : undefined,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina
            })}`
        ),

    obtener: (id) => pedir<Factura>(`/facturas/${id}`),

    listarEstados: () => pedir<EstadoDeFactura[]>('/facturas/estados'),

    /* Los datos del taller y el límite salen del servidor, no de una constante (§11.5). */
    obtenerDatosDelTaller: () => pedir<DatosDelTaller>('/facturas/datos-taller'),

    crear: (datos) => pedir<Factura>('/facturas', { method: 'POST', body: JSON.stringify(datos) }),

    agregarProducto: (id, datos) => pedir<Factura>(`/facturas/${id}/productos`, { method: 'POST', body: JSON.stringify(datos) }),

    agregarServicio: (id, datos) => pedir<Factura>(`/facturas/${id}/servicios`, { method: 'POST', body: JSON.stringify(datos) }),

    /* #107. */
    actualizarEstadoYSaldo: (id, estado) => pedir<Factura>(`/facturas/${id}/estado${estado ? `?estado=${encodeURIComponent(estado)}` : ''}`, { method: 'PATCH' }),

    /* #108. Sin bandera: la autorización la concede el permiso de la sesión. */
    anular: (id, motivo) => pedir<Factura>(`/facturas/${id}/anular`, { method: 'PATCH', body: JSON.stringify({ motivo }) }),

    obtenerMotivoAnulacion: (id) => pedir<MotivoDeAnulacionFactura | null>(`/facturas/${id}/motivo-anulacion`),

    /* #109. Datos, no PDF: el documento se arma e imprime en el navegador. */
    obtenerParaImpresion: (id) => pedir<FacturaParaImpresion>(`/facturas/${id}/impresion`)
};

/** Descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
