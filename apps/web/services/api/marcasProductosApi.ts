import { MarcaProducto } from '@/types';
import { MarcasProductosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/marcas-productos';

export const marcasProductosApi: MarcasProductosService = {
    listar: () => pedir<MarcaProducto[]>(RAIZ)
};
