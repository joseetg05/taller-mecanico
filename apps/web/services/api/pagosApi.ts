import { CajeroConPagos, CuadreDeFactura, Factura, FormaDePago, PaginaDePagos } from '@/types';
import { PagosService } from '../contratos';
import { pedir } from './cliente';

export const pagosApi: PagosService = {
    listarFormasDePago: () => pedir<FormaDePago[]>('/pagos/formas'),

    /* Devuelve la factura recargada: el saldo nuevo lo dice el servidor, no una resta local (§2.f). */
    registrar: (facturaId, datos) => pedir<Factura>(`/facturas/${facturaId}/pagos`, { method: 'POST', body: JSON.stringify(datos) }),

    /* #112. Sólo lectura: el procedimiento no escribe. */
    obtenerCuadre: (facturaId) => pedir<CuadreDeFactura>(`/facturas/${facturaId}/saldo`),

    /* #113. Filtros, paginación y arqueo, todo del servidor. */
    listar: (filtros = {}) =>
        pedir<PaginaDePagos>(
            `/pagos${consulta({
                formaPagoId: filtros.formaPagoId,
                usuarioId: filtros.usuarioId,
                clienteId: filtros.clienteId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina
            })}`
        ),

    listarCajeros: () => pedir<CajeroConPagos[]>('/pagos/cajeros')
};

/** Descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
