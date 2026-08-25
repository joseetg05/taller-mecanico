import { CategoriaProducto, CategoriaProductoNuevo, CambiosDeCategoriaProducto } from '@/types';
import { CategoriasProductosService } from '../contratos';
import { ErrorDeNegocio } from '../contratos';

const CLAVE = 'categorias-productos-mock';

function leer(): CategoriaProducto[] {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(CLAVE) : null;
    return raw ? JSON.parse(raw) : [];
}

function guardar(lista: CategoriaProducto[]) {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
}

export const categoriasProductosLocal: CategoriasProductosService = {
    listar: async () => leer(),

    obtener: async (id) => leer().find((c) => c.id === id) ?? null,

    crear: async (datos) => {
        const lista = leer();
        if (lista.some((c) => c.nombre.toLowerCase() === datos.nombre.trim().toLowerCase())) {
            throw new ErrorDeNegocio('Ya existe un registro con ese nombre.');
        }
        const nuevo: CategoriaProducto = {
            id: lista.length ? Math.max(...lista.map((c) => c.id)) + 1 : 1,
            nombre: datos.nombre.trim(),
            activo: datos.activo ?? true
        };
        guardar([...lista, nuevo]);
        return nuevo;
    },

    actualizar: async (id, cambios) => {
        const lista = leer();
        const indice = lista.findIndex((c) => c.id === id);
        if (indice === -1) throw new ErrorDeNegocio('El registro no existe.');

        if (lista.some((c) => c.id !== id && c.nombre.toLowerCase() === cambios.nombre.trim().toLowerCase())) {
            throw new ErrorDeNegocio('Ya existe un registro con ese nombre.');
        }

        lista[indice] = { ...lista[indice], nombre: cambios.nombre.trim(), activo: cambios.activo };
        guardar(lista);
        return lista[indice];
    },

    cambiarEstado: async (id, activo) => {
        const lista = leer();
        const indice = lista.findIndex((c) => c.id === id);
        if (indice === -1) throw new ErrorDeNegocio('El registro no existe.');
        lista[indice] = { ...lista[indice], activo };
        guardar(lista);
        return lista[indice];
    },

    eliminar: async (id) => {
        const lista = leer();
        const indice = lista.findIndex((c) => c.id === id);
        if (indice === -1) throw new ErrorDeNegocio('El registro no existe.');

        // Simulamos que hay productos asociados si el id es 1, 2 o 3 (para probar)
        if (id <= 3 && lista[indice].activo) {
            throw new ErrorDeNegocio('No se puede eliminar: hay productos asociados.');
        }

        guardar(lista.filter((c) => c.id !== id));
    }
};
