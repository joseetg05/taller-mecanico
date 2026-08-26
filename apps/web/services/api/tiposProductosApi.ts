import { TipoProducto } from '@/types';
import { TiposProductosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/tipos-productos';

export const tiposProductosApi: TiposProductosService = {
    listar: () => pedir<TipoProducto[]>(RAIZ)
};
