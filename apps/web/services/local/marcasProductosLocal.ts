import { MarcaProducto } from '@/types';
import { MarcasProductosService } from '../contratos';

const CLAVE = 'marcas-productos-mock';

const SEMILLA: MarcaProducto[] = [
    { id: 1, nombre: 'Bosch', activo: true },
    { id: 2, nombre: 'NGK', activo: true },
    { id: 3, nombre: 'Mobil', activo: true },
    { id: 4, nombre: 'Genérico', activo: true }
];

function leer(): MarcaProducto[] {
    if (typeof window === 'undefined') return SEMILLA;
    const raw = localStorage.getItem(CLAVE);
    if (!raw) {
        localStorage.setItem(CLAVE, JSON.stringify(SEMILLA));
        return SEMILLA;
    }
    return JSON.parse(raw);
}

export const marcasProductosLocal: MarcasProductosService = {
    listar: async () => leer()
};
