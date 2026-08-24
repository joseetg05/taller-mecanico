import { ContactoDelProveedor, ContactoNuevo, FiltrosDeComprasDeProveedor, PaginaDeCompras, ProductoDelProveedor, Proveedor, ProveedorNuevo, SaldosDelProveedor } from '@/types';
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

    eliminarContacto: (proveedorId, contactoId) => pedir<ContactoDelProveedor[]>(`/proveedores/${proveedorId}/contactos/${contactoId}`, { method: 'DELETE' }),

    /* #96 — sólo lectura. */
    listarCompras: (proveedorId, filtros = {}) =>
        pedir<PaginaDeCompras>(
            `/proveedores/${proveedorId}/compras${consulta({
                estadoCompraId: filtros.estadoCompraId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                soloConSaldo: filtros.soloConSaldo ? 'true' : undefined,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina
            })}`
        ),

    obtenerSaldos: (proveedorId) => pedir<SaldosDelProveedor>(`/proveedores/${proveedorId}/saldos`)
};

/** Igual que el de movimientos: descarta los vacíos para no mandar `?desde=` sin valor. */
function consulta(filtros: Record<string, string | number | undefined>): string {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
}
