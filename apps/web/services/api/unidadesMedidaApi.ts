import { UnidadMedida, UnidadMedidaNueva, CambiosDeUnidadMedida } from '@/types';
import { UnidadesMedidaService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/unidades-medida';

export const unidadesMedidaApi: UnidadesMedidaService = {
    listar: () => pedir<UnidadMedida[]>(RAIZ),
    obtener: (id) => pedir<UnidadMedida | null>(`${RAIZ}/${id}`),
    crear: (datos: UnidadMedidaNueva) => pedir<UnidadMedida>(RAIZ, { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios: CambiosDeUnidadMedida) => pedir<UnidadMedida>(`${RAIZ}/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, activo) => pedir<UnidadMedida>(`${RAIZ}/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado: activo }) }),
    eliminar: (id) => pedir<void>(`${RAIZ}/${id}`, { method: 'DELETE' })
};