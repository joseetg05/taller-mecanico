import { Impuesto } from '@/types';
import { ImpuestosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/impuestos';

export const impuestosApi: ImpuestosService = {
    listar: () => pedir<Impuesto[]>(RAIZ)
};
