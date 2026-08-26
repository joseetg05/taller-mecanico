import { CategoriaServicio } from '@/types';
import { CategoriasServiciosService } from '../contratos';
import { ErrorDeNegocio } from '../contratos';

const CLAVE = 'categorias-servicios-mock';

const SEMILLA: CategoriaServicio[] = [
    { id: 1, nombre: 'Mantenimiento', activo: true },
    { id: 2, nombre: 'Reparación mecánica', activo: true },
    { id: 3, nombre: 'Diagnóstico', activo: true },
    { id: 4, nombre: 'Electricidad', activo: true }
];

function leer(): CategoriaServicio[] {
    if (typeof window === 'undefined') {
        return SEMILLA;
    }

    const raw = localStorage.getItem(CLAVE);
    if (!raw) {
        localStorage.setItem(CLAVE, JSON.stringify(SEMILLA));
        return SEMILLA;
    }

    return JSON.parse(raw);
}

function guardar(lista: CategoriaServicio[]) {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
}

export const categoriasServiciosLocal: CategoriasServiciosService = {
    listar: async () => leer(),

    obtener: async (id) => leer().find((c) => c.id === id) ?? null,

    crear: async (datos) => {
        const lista = leer();
        if (lista.some((c) => c.nombre.toLowerCase() === datos.nombre.trim().toLowerCase())) {
            throw new ErrorDeNegocio('Ya existe una categoría con ese nombre.');
        }
        const nuevo: CategoriaServicio = {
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
        if (indice === -1) throw new ErrorDeNegocio('La categoría no existe.');

        if (lista.some((c) => c.id !== id && c.nombre.toLowerCase() === cambios.nombre.trim().toLowerCase())) {
            throw new ErrorDeNegocio('Ya existe una categoría con ese nombre.');
        }

        lista[indice] = { ...lista[indice], nombre: cambios.nombre.trim(), activo: cambios.activo };
        guardar(lista);
        return lista[indice];
    },

    cambiarEstado: async (id, activo) => {
        const lista = leer();
        const indice = lista.findIndex((c) => c.id === id);
        if (indice === -1) throw new ErrorDeNegocio('La categoría no existe.');
        lista[indice] = { ...lista[indice], activo };
        guardar(lista);
        return lista[indice];
    },

    eliminar: async (id) => {
        const lista = leer();
        const indice = lista.findIndex((c) => c.id === id);
        if (indice === -1) throw new ErrorDeNegocio('La categoría no existe.');

        // Simulamos que hay servicios asociados a las categorías 1 y 2 (para probar).
        if (id <= 2 && lista[indice].activo) {
            throw new ErrorDeNegocio('No se puede eliminar: hay servicios asociados.');
        }

        guardar(lista.filter((c) => c.id !== id));
    }
};
