import { ConsultaPermisos, PaginaDePermisos, Permiso } from '@/types';
import { PermisosService } from '../contratos';
import { pedir } from './cliente';

/** Sólo viajan los filtros con valor: el SP ya tiene sus propios valores por defecto. */
function aQuery(consulta: ConsultaPermisos = {}): string {
    const parametros = new URLSearchParams();

    if (consulta.busqueda?.trim()) {
        parametros.set('busqueda', consulta.busqueda.trim());
    }

    if (consulta.pagina) {
        parametros.set('pagina', String(consulta.pagina));
    }

    if (consulta.tamanioPagina) {
        parametros.set('tamanioPagina', String(consulta.tamanioPagina));
    }

    if (consulta.orden) {
        parametros.set('orden', consulta.orden);
    }

    const texto = parametros.toString();

    return texto ? `?${texto}` : '';
}

export const permisosApi: PermisosService = {
    listar: (consulta) => pedir<PaginaDePermisos>(`/permisos${aQuery(consulta)}`),
    obtener: (id) => pedir<Permiso | null>(`/permisos/${id}`),
    crear: (datos) => pedir<Permiso>('/permisos', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Permiso>(`/permisos/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    eliminar: (id) => pedir<void>(`/permisos/${id}`, { method: 'DELETE' })
};
