import { DefinicionDeCatalogo, ElementoDeCatalogo } from '@/types';
import { CatalogosVehiculosService } from '../contratos';
import { pedir } from './cliente';

const RAIZ = '/catalogos-vehiculos';

export const catalogosVehiculosApi: CatalogosVehiculosService = {
    listarDefiniciones: () => pedir<DefinicionDeCatalogo[]>(RAIZ),
    listar: (catalogo, marcaId) => pedir<ElementoDeCatalogo[]>(`${RAIZ}/${catalogo}${marcaId ? `?marcaId=${marcaId}` : ''}`),
    crear: (catalogo, datos) => pedir<ElementoDeCatalogo>(`${RAIZ}/${catalogo}`, { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (catalogo, id, cambios) => pedir<ElementoDeCatalogo>(`${RAIZ}/${catalogo}/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (catalogo, id, activo) => pedir<ElementoDeCatalogo>(`${RAIZ}/${catalogo}/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    // 204 sin cuerpo: `pedir` ya devuelve undefined en ese caso.
    eliminar: (catalogo, id) => pedir<void>(`${RAIZ}/${catalogo}/${id}`, { method: 'DELETE' })
};
