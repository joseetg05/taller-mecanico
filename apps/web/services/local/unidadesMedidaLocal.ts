import { UnidadMedida, UnidadMedidaNueva, CambiosDeUnidadMedida } from '@/types';
import { UnidadesMedidaService } from '../contratos';
import { ErrorDeNegocio } from '../contratos';

const CLAVE = 'unidades-medida-mock';

function leer(): UnidadMedida[] {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(CLAVE) : null;
    return raw ? JSON.parse(raw) : [];
}

function guardar(lista: UnidadMedida[]) {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
}

export const unidadesMedidaLocal: UnidadesMedidaService = {
    listar: async () => leer(),

    obtener: async (id) => leer().find((u) => u.id === id) ?? null,

    crear: async (datos) => {
        const lista = leer();
        const nombreLimpio = datos.nombre.trim().toLowerCase();
        const abrevLimpia = datos.abreviatura.trim().toLowerCase();

        if (lista.some((u) => u.nombre.toLowerCase() === nombreLimpio)) {
            throw new ErrorDeNegocio('Ya existe un registro con ese nombre.');
        }
        if (lista.some((u) => u.abreviatura.toLowerCase() === abrevLimpia)) {
            throw new ErrorDeNegocio('Ya existe un registro con esa abreviatura.');
        }

        const nuevo: UnidadMedida = {
            id: lista.length ? Math.max(...lista.map((u) => u.id)) + 1 : 1,
            nombre: datos.nombre.trim(),
            abreviatura: datos.abreviatura.trim(),
            activo: datos.activo ?? true
        };
        guardar([...lista, nuevo]);
        return nuevo;
    },

    actualizar: async (id, cambios) => {
        const lista = leer();
        const indice = lista.findIndex((u) => u.id === id);
        if (indice === -1) throw new ErrorDeNegocio('El registro no existe.');

        const nombreLimpio = cambios.nombre.trim().toLowerCase();
        const abrevLimpia = cambios.abreviatura.trim().toLowerCase();

        if (lista.some((u) => u.id !== id && u.nombre.toLowerCase() === nombreLimpio)) {
            throw new ErrorDeNegocio('Ya existe un registro con ese nombre.');
        }
        if (lista.some((u) => u.id !== id && u.abreviatura.toLowerCase() === abrevLimpia)) {
            throw new ErrorDeNegocio('Ya existe un registro con esa abreviatura.');
        }

        lista[indice] = { ...lista[indice], nombre: cambios.nombre.trim(), abreviatura: cambios.abreviatura.trim(), activo: cambios.activo };
        guardar(lista);
        return lista[indice];
    },

    cambiarEstado: async (id, activo) => {
        const lista = leer();
        const indice = lista.findIndex((u) => u.id === id);
        if (indice === -1) throw new ErrorDeNegocio('El registro no existe.');
        lista[indice] = { ...lista[indice], activo };
        guardar(lista);
        return lista[indice];
    },

    eliminar: async (id) => {
        const lista = leer();
        const indice = lista.findIndex((u) => u.id === id);
        if (indice === -1) throw new ErrorDeNegocio('El registro no existe.');

        // Simulamos productos asociados para probar
        if (id <= 3 && lista[indice].activo) {
            throw new ErrorDeNegocio('No se puede eliminar: hay productos asociados.');
        }

        guardar(lista.filter((u) => u.id !== id));
    }
};
