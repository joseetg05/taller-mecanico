import { TipoProducto } from '@/types';
import { TiposProductosService } from '../contratos';

const CLAVE = 'tipos-productos-mock';

const SEMILLA: TipoProducto[] = [
    { id: 1, nombre: 'Repuesto', activo: true },
    { id: 2, nombre: 'Lubricante', activo: true },
    { id: 3, nombre: 'Accesorio', activo: true },
    { id: 4, nombre: 'Herramienta', activo: true }
];

function leer(): TipoProducto[] {
    if (typeof window === 'undefined') return SEMILLA;
    const raw = localStorage.getItem(CLAVE);
    if (!raw) {
        localStorage.setItem(CLAVE, JSON.stringify(SEMILLA));
        return SEMILLA;
    }
    return JSON.parse(raw);
}

export const tiposProductosLocal: TiposProductosService = {
    listar: async () => leer()
};
