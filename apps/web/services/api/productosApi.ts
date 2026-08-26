import { CambiosDeProducto, CompatibilidadDeProducto, Producto, ProductoNuevo } from '@/types';
import { ProductosService } from '../contratos';
import { pedir } from './cliente';

export const productosApi: ProductosService = {
    listar: (vehiculoId, soloCompatibles = false) => {
        const partes: string[] = [];

        if (vehiculoId) {
            partes.push(`compatibleConVehiculo=${vehiculoId}`);
        }

        if (soloCompatibles) {
            partes.push('soloCompatibles=true');
        }

        return pedir<Producto[]>(`/productos${partes.length > 0 ? `?${partes.join('&')}` : ''}`);
    },

    obtener: (id) => pedir<Producto | null>(`/productos/${id}`),

    /* #82: alta, edición, estado y eliminación. */
    crear: (datos: ProductoNuevo) => pedir<Producto>('/productos', { method: 'POST', body: JSON.stringify(datos) }),

    actualizar: (id, cambios: CambiosDeProducto) => pedir<Producto>(`/productos/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),

    cambiarEstado: (id, activo) => pedir<Producto>(`/productos/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado: activo }) }),

    eliminar: (id) => pedir<void>(`/productos/${id}`, { method: 'DELETE' }),

    listarCompatibilidades: (productoId) => pedir<CompatibilidadDeProducto[]>(`/productos/${productoId}/compatibilidades`),

    agregarCompatibilidad: (productoId, datos) =>
        pedir<CompatibilidadDeProducto[]>(`/productos/${productoId}/compatibilidades`, { method: 'POST', body: JSON.stringify(datos) }),

    /* Las dos claves del vehículo van en la ruta: la tabla no tiene id de compatibilidad (§2.a). */
    eliminarCompatibilidad: (productoId, marcaVehiculoId, modeloVehiculoId) =>
        pedir<CompatibilidadDeProducto[]>(`/productos/${productoId}/compatibilidades/${marcaVehiculoId}/${modeloVehiculoId}`, { method: 'DELETE' })
};
