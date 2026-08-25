import { ContactoDelProveedor, ContactoNuevo, PaginaDeCompras, ProductoDelProveedor, Proveedor, ProveedorNuevo, SaldosDelProveedor } from '@/types';
import { ErrorDeNegocio, ProveedoresService } from '../contratos';
import {
    demora,
    escribirContactosDeProveedor,
    escribirProductosDeProveedor,
    escribirProveedores,
    leerContactosDeProveedor,
    leerProductosDeProveedor,
    leerProveedores
} from './almacen';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CONTACTO_SIN_NOMBRE, MENSAJE_IDENTIFICACION_REPETIDA, MENSAJE_PRODUCTO_YA_ASOCIADO } from '../../data/proveedores';

/**
 * Mock de proveedores (#94).
 *
 * **Más pobre que la API, nunca más permisivo**: reproduce las dos validaciones que rechazan
 * —obligatorios y cédula repetida— y no inventa nada que la API no haga. `tieneCompras` es siempre
 * `false`, igual que contra la base real hasta el #97.
 */
const listaGuardada = (): Proveedor[] => leerProveedores();

/** El principal es el de **menor id**: la tabla no tiene `EsPrincipal`, igual que contra la base. */
const conPrincipal = (todos: ContactoDelProveedor[], proveedorId: number): ContactoDelProveedor[] => {
    const propios = todos.filter((c) => c.proveedorId === proveedorId).sort((a, b) => a.id - b.id);

    return propios.map((c, indice) => ({ ...c, esPrincipal: indice === 0 }));
};

const conContacto = (base: Proveedor, datos: ProveedorNuevo): Proveedor => ({
    ...base,
    tipoIdentificacionId: datos.tipoIdentificacionId,
    identificacion: datos.identificacion.trim(),
    razonSocial: datos.razonSocial.trim(),
    telefono: datos.telefono?.trim() || null,
    correo: datos.correo?.trim() || null,
    direccion: datos.direccion?.trim() || null,
    condicionesPago: datos.condicionesPago?.trim() || null,
    contactoPrincipal: datos.contactoNombre?.trim() || null,
    contactoPrincipalCargo: datos.contactoCargo?.trim() || null,
    contactoPrincipalTelefono: datos.contactoTelefono?.trim() || null,
    contactoPrincipalCorreo: datos.contactoCorreo?.trim() || null,
    contactos: datos.contactoNombre?.trim() ? 1 : 0
});

const validar = (datos: ProveedorNuevo, lista: Proveedor[], id?: number): void => {
    if (!datos.identificacion?.trim() || !datos.razonSocial?.trim()) {
        throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
    }

    if (lista.some((p) => p.identificacion === datos.identificacion.trim() && p.id !== id)) {
        throw new ErrorDeNegocio(MENSAJE_IDENTIFICACION_REPETIDA);
    }
};

export const proveedoresLocal: ProveedoresService = {
    async listar(soloActivos = false) {
        const lista = listaGuardada();

        return demora(soloActivos ? lista.filter((p) => p.activo) : lista);
    },

    async obtener(id) {
        return demora(listaGuardada().find((p) => p.id === id) ?? null);
    },

    async validarIdentificacion(identificacion, proveedorId) {
        const lista = listaGuardada();

        return demora({ disponible: !lista.some((p) => p.identificacion === identificacion.trim() && p.id !== proveedorId) });
    },

    async crear(datos) {
        const lista = listaGuardada();

        validar(datos, lista);

        const nuevo = conContacto(
            {
                id: Math.max(0, ...lista.map((p) => p.id)) + 1,
                tipoIdentificacionId: datos.tipoIdentificacionId,
                identificacion: '',
                razonSocial: '',
                telefono: null,
                correo: null,
                direccion: null,
                condicionesPago: null,
                activo: true,
                /* Como contra la base: `Compras` está vacía hasta el #97. */
                tieneCompras: false,
                compras: 0,
                contactoPrincipalId: null,
                contactoPrincipal: null,
                contactoPrincipalCargo: null,
                contactoPrincipalTelefono: null,
                contactoPrincipalCorreo: null,
                contactos: 0
            },
            datos
        );

        escribirProveedores([...lista, nuevo]);

        return demora(nuevo);
    },

    async actualizar(id, datos) {
        const lista = listaGuardada();

        validar(datos, lista, id);

        const actual = lista.find((p) => p.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El proveedor indicado no existe.');
        }

        const actualizado = conContacto(actual, datos);

        escribirProveedores(lista.map((p) => (p.id === id ? actualizado : p)));

        return demora(actualizado);
    },

    /*
     * #95. El mock guarda las asociaciones y los contactos en memoria del navegador y **reproduce las
     * validaciones que rechazan** —duplicado y contacto sin nombre—: más pobre que la API, nunca más
     * permisivo. Lo que no hace es filtrar el catálogo de productos, que es del módulo de productos.
     */
    async listarProductos(proveedorId) {
        return demora(leerProductosDeProveedor().filter((p) => p.proveedorId === proveedorId));
    },

    async asignarProducto(proveedorId, productoId, precioCompra) {
        const lista = leerProductosDeProveedor();

        if (lista.some((p) => p.proveedorId === proveedorId && p.productoId === productoId)) {
            throw new ErrorDeNegocio(MENSAJE_PRODUCTO_YA_ASOCIADO);
        }

        const nuevo: ProductoDelProveedor = {
            productoId,
            proveedorId,
            precioCompra,
            producto: `Producto ${productoId}`,
            codigoInterno: '',
            precioVenta: 0,
            activo: true
        };

        escribirProductosDeProveedor([...lista, nuevo]);

        return demora(lista.concat(nuevo).filter((p) => p.proveedorId === proveedorId));
    },

    async actualizarPrecioCompra(proveedorId, productoId, precioCompra) {
        const lista = leerProductosDeProveedor().map((p) =>
            p.proveedorId === proveedorId && p.productoId === productoId ? { ...p, precioCompra } : p
        );

        escribirProductosDeProveedor(lista);

        return demora(lista.filter((p) => p.proveedorId === proveedorId));
    },

    async eliminarProducto(proveedorId, productoId) {
        const lista = leerProductosDeProveedor().filter((p) => !(p.proveedorId === proveedorId && p.productoId === productoId));

        escribirProductosDeProveedor(lista);

        return demora(lista.filter((p) => p.proveedorId === proveedorId));
    },

    /** El principal es el de menor id, igual que contra la base: la columna no existe. */
    async listarContactos(proveedorId) {
        return demora(conPrincipal(leerContactosDeProveedor(), proveedorId));
    },

    async agregarContacto(proveedorId, datos) {
        const lista = leerContactosDeProveedor();

        if (!datos.nombre?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_CONTACTO_SIN_NOMBRE);
        }

        const nuevo: ContactoDelProveedor = {
            id: Math.max(0, ...lista.map((c) => c.id)) + 1,
            proveedorId,
            nombre: datos.nombre.trim(),
            cargo: datos.cargo?.trim() || null,
            telefono: datos.telefono?.trim() || null,
            correo: datos.correo?.trim() || null,
            esPrincipal: false
        };

        escribirContactosDeProveedor([...lista, nuevo]);

        return demora(conPrincipal([...lista, nuevo], proveedorId));
    },

    async actualizarContacto(proveedorId, contactoId, datos) {
        if (!datos.nombre?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_CONTACTO_SIN_NOMBRE);
        }

        const lista = leerContactosDeProveedor().map((c) =>
            c.id === contactoId
                ? {
                      ...c,
                      nombre: datos.nombre.trim(),
                      cargo: datos.cargo?.trim() || null,
                      telefono: datos.telefono?.trim() || null,
                      correo: datos.correo?.trim() || null
                  }
                : c
        );

        escribirContactosDeProveedor(lista);

        return demora(conPrincipal(lista, proveedorId));
    },

    async eliminarContacto(proveedorId, contactoId) {
        const lista = leerContactosDeProveedor().filter((c) => c.id !== contactoId);

        escribirContactosDeProveedor(lista);

        return demora(conPrincipal(lista, proveedorId));
    },

    /**
     * #96. El mock devuelve **vacío**: las compras son el #97 y no hay nada que simular sin ellas.
     * Más pobre que la API, nunca más permisivo — inventar saldos acá mostraría deuda que no existe.
     */
    async listarCompras() {
        return demora({ total: 0, pagina: 1, tamanioPagina: 25, compras: [] } as PaginaDeCompras);
    },

    async obtenerSaldos() {
        return demora({ totalAdeudado: 0, comprasConSaldo: 0, condicionesPago: null, detalle: [] } as SaldosDelProveedor);
    },

    async cambiarEstado(id, activo) {
        const lista = listaGuardada();
        const actual = lista.find((p) => p.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El proveedor indicado no existe.');
        }

        const actualizado = { ...actual, activo };

        escribirProveedores(lista.map((p) => (p.id === id ? actualizado : p)));

        return demora(actualizado);
    }
};
