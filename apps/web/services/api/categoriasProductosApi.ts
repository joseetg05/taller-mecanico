import { CategoriaProducto, CategoriaProductoNuevo, CambiosDeCategoriaProducto } from '@/types';
import { CategoriasProductosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/categorias-productos';

export const categoriasProductosApi: CategoriasProductosService = {
    listar: () => pedir<CategoriaProducto[]>(RAIZ),
    obtener: (id) => pedir<CategoriaProducto | null>(`${RAIZ}/${id}`),
    crear: (datos: CategoriaProductoNuevo) => pedir<CategoriaProducto>(RAIZ, { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios: CambiosDeCategoriaProducto) => pedir<CategoriaProducto>(`${RAIZ}/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<CategoriaProducto>(`${RAIZ}/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado: activo }) }),
    eliminar: (id) => pedir<void>(`${RAIZ}/${id}`, { method: 'DELETE' })
};
