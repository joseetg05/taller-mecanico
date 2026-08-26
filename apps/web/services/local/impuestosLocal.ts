import { Impuesto } from '@/types';
import { ImpuestosService } from '../contratos';

const CLAVE = 'impuestos-mock';

const SEMILLA: Impuesto[] = [
    { id: 1, nombre: 'IVA 13%', porcentaje: 13, activo: true },
    { id: 2, nombre: 'Exento', porcentaje: 0, activo: true }
];

function leer(): Impuesto[] {
    if (typeof window === 'undefined') return SEMILLA;
    const raw = localStorage.getItem(CLAVE);
    if (!raw) {
        localStorage.setItem(CLAVE, JSON.stringify(SEMILLA));
        return SEMILLA;
    }
    return JSON.parse(raw);
}

export const impuestosLocal: ImpuestosService = {
    listar: async () => leer()
};
