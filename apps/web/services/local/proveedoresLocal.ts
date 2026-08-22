import { Proveedor, ProveedorNuevo } from '@/types';
import { ErrorDeNegocio, ProveedoresService } from '../contratos';
import { demora, escribirProveedores, leerProveedores } from './almacen';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_IDENTIFICACION_REPETIDA } from '../../data/proveedores';

/**
 * Mock de proveedores (#94).
 *
 * **Más pobre que la API, nunca más permisivo**: reproduce las dos validaciones que rechazan
 * —obligatorios y cédula repetida— y no inventa nada que la API no haga. `tieneCompras` es siempre
 * `false`, igual que contra la base real hasta el #97.
 */
const listaGuardada = (): Proveedor[] => leerProveedores();

const conContacto = (base: Proveedor, datos: ProveedorNuevo): Proveedor => ({
    ...base,
    tipoIdentificacion: datos.tipoIdentificacion?.trim() || null,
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
                tipoIdentificacion: null,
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
