import { ExistenciaDeProducto, FiltrosDeMovimientos, MovimientoDeInventario, TipoDeMovimiento } from '@/types';
import { MovimientosService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: Record<string, string | number | undefined>): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const movimientosApi: MovimientosService = {
    listarTipos: () => pedir<TipoDeMovimiento[]>('/inventario/tipos-movimiento'),

    listar: (filtros: FiltrosDeMovimientos = {}) => pedir<MovimientoDeInventario[]>(`/inventario/movimientos${consulta({ ...filtros })}`),

    listarExistencias: (productoId, bodegaId) => pedir<ExistenciaDeProducto[]>(`/inventario/existencias${consulta({ productoId, bodegaId })}`),

    registrar: (datos) => pedir<MovimientoDeInventario>('/inventario/movimientos', { method: 'POST', body: JSON.stringify(datos) })
};
