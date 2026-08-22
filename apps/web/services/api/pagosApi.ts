import { Factura, FormaDePago } from '@/types';
import { PagosService } from '../contratos';
import { pedir } from './cliente';

export const pagosApi: PagosService = {
    listarFormasDePago: () => pedir<FormaDePago[]>('/pagos/formas'),

    /* Devuelve la factura recargada: el saldo nuevo lo dice el servidor, no una resta local (§2.f). */
    registrar: (facturaId, datos) => pedir<Factura>(`/facturas/${facturaId}/pagos`, { method: 'POST', body: JSON.stringify(datos) })
};
