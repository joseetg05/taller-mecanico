import { Compra, EstadoDeCompra, FormaDePago } from '@/types';
import { ComprasService } from '../contratos';
import { pedir } from './cliente';

export const comprasApi: ComprasService = {
    listar: () => pedir<Compra[]>('/compras'),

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
