import { Compra, EstadoDeCompra, FormaDePago, PaginaDeComprasLista } from '@/types';
import { ComprasService } from '../contratos';
import { pedir } from './cliente';

export const comprasApi: ComprasService = {
    listar: (filtros = {}) =>
        pedir<PaginaDeComprasLista>(
            `/compras${consulta({
                proveedorId: filtros.proveedorId,
                estadoCompraId: filtros.estadoCompraId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                soloConSaldo: filtros.soloConSaldo ? 'true' : undefined,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina
            })}`
        ),

    obtener: (id) => pedir<Compra>(`/compras/${id}`),

    /* Los ids del catálogo salen del servidor: los del front no son los de la base (§11.5). */
    listarEstados: () => pedir<EstadoDeCompra[]>('/compras/estados'),

    listarFormasDePago: () => pedir<FormaDePago[]>('/compras/formas-pago'),

    crear: (datos) => pedir<Compra>('/compras', { method: 'POST', body: JSON.stringify(datos) }),

    agregarLinea: (id, datos) => pedir<Compra>(`/compras/${id}/lineas`, { method: 'POST', body: JSON.stringify(datos) }),

    /* #98. Suma existencias y registra un movimiento por producto, en una transacción. */
    confirmar: (id, bodegaId) => pedir<Compra>(`/compras/${id}/confirmar${bodegaId ? `?bodegaId=${bodegaId}` : ''}`, { method: 'PATCH' }),

    /* #99. Sin bandera de autorización: la concede el permiso de la sesión. */
    anular: (id, motivo) => pedir<Compra>(`/compras/${id}/anular`, { method: 'PATCH', body: JSON.stringify({ motivo }) })
};

/** Descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
