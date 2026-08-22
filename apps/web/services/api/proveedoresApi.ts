import { ContactoDelProveedor, ContactoNuevo, ProductoDelProveedor, Proveedor, ProveedorNuevo } from '@/types';
import { ProveedoresService } from '../contratos';
import { pedir } from './cliente';

export const proveedoresApi: ProveedoresService = {
    /* Criterio 4: el catálogo de compras pide `soloActivos`; la administración, todos. */
    listar: (soloActivos = false) => pedir<Proveedor[]>(`/proveedores${soloActivos ? '?soloActivos=true' : ''}`),

    obtener: (id) => pedir<Proveedor>(`/proveedores/${id}`),

    validarIdentificacion: (identificacion, proveedorId) =>
        pedir<{ disponible: boolean }>(
            `/proveedores/disponibilidad?identificacion=${encodeURIComponent(identificacion)}${proveedorId ? `&proveedorId=${proveedorId}` : ''}`
        ),

    crear: (datos) => pedir<Proveedor>('/proveedores', { method: 'POST', body: JSON.stringify(datos) }),

    actualizar: (id, datos) => pedir<Proveedor>(`/proveedores/${id}`, { method: 'PATCH', body: JSON.stringify(datos) }),

    /* Endpoint aparte de la edición: desactivar no es corregir un teléfono. */
    cambiarEstado: (id, activo) => pedir<Proveedor>(`/proveedores/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),

    /* #95 — productos suministrados. */
    listarProductos: (proveedorId) => pedir<ProductoDelProveedor[]>(`/proveedores/${proveedorId}/productos`),

    asignarProducto: (proveedorId, productoId, precioCompra) =>
        pedir<ProductoDelProveedor[]>(`/proveedores/${proveedorId}/productos`, { method: 'POST', body: JSON.stringify({ productoId, precioCompra }) }),

    actualizarPrecioCompra: (proveedorId, productoId, precioCompra) =>
        pedir<ProductoDelProveedor[]>(`/proveedores/${proveedorId}/productos/${productoId}`, { method: 'PATCH', body: JSON.stringify({ precioCompra }) }),

    eliminarProducto: (proveedorId, productoId) => pedir<ProductoDelProveedor[]>(`/proveedores/${proveedorId}/productos/${productoId}`, { method: 'DELETE' }),

    /* #95 — contactos. */
    listarContactos: (proveedorId) => pedir<ContactoDelProveedor[]>(`/proveedores/${proveedorId}/contactos`),

    agregarContacto: (proveedorId, datos) => pedir<ContactoDelProveedor[]>(`/proveedores/${proveedorId}/contactos`, { method: 'POST', body: JSON.stringify(datos) }),

    actualizarContacto: (proveedorId, contactoId, datos) =>
        pedir<ContactoDelProveedor[]>(`/proveedores/${proveedorId}/contactos/${contactoId}`, { method: 'PATCH', body: JSON.stringify(datos) }),

    eliminarContacto: (proveedorId, contactoId) => pedir<ContactoDelProveedor[]>(`/proveedores/${proveedorId}/contactos/${contactoId}`, { method: 'DELETE' })
};
