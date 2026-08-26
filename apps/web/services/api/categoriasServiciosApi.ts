import { CategoriaServicio, CategoriaServicioNuevo, CambiosDeCategoriaServicio } from '@/types';
import { CategoriasServiciosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/servicios/categorias';

export const categoriasServiciosApi: CategoriasServiciosService = {
    listar: () => pedir<CategoriaServicio[]>(RAIZ),
    obtener: (id) => pedir<CategoriaServicio | null>(`${RAIZ}/${id}`),
    crear: (datos: CategoriaServicioNuevo) => pedir<CategoriaServicio>(RAIZ, { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios: CambiosDeCategoriaServicio) => pedir<CategoriaServicio>(`${RAIZ}/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<CategoriaServicio>(`${RAIZ}/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado: activo }) }),
    eliminar: (id) => pedir<void>(`${RAIZ}/${id}`, { method: 'DELETE' })
};
