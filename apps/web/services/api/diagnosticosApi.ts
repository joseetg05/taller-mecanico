import { Diagnostico, EventoDeDiagnostico, FiltrosDeDiagnosticos, FiltrosDeDiagnosticosPaginados, PaginaDeDiagnosticos } from '@/types';
import { DiagnosticosService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: FiltrosDeDiagnosticos = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const diagnosticosApi: DiagnosticosService = {
    listar: (filtros) => pedir<Diagnostico[]>(`/diagnosticos${consulta(filtros)}`),
    /** #292: la grilla lazy. Con `pagina`/`tamanioPagina`/`orden`/`busqueda` la API devuelve `{ items, total }`. */
    listarPaginado: (filtros: FiltrosDeDiagnosticosPaginados = {}) => pedir<PaginaDeDiagnosticos>(`/diagnosticos${consulta(filtros as never)}`),
    listarEstadosDeDiagnostico: () => pedir<{ id: number; nombre: string; activo: boolean }[]>('/diagnosticos/estados'),
    obtener: (id) => pedir<Diagnostico | null>(`/diagnosticos/${id}`),
    crear: (datos) => pedir<Diagnostico>('/diagnosticos', { method: 'POST', body: JSON.stringify(datos) }),

    /*
     * #56. El estado va por su propio endpoint: es el que valida la máquina de estados y registra el
     * «quién y cuándo». El PATCH general responde 400 si le llega `estadoDiagnosticoId`.
     */
    actualizar: (id, cambios) => pedir<Diagnostico>(`/diagnosticos/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, estadoDiagnosticoId) => pedir<Diagnostico>(`/diagnosticos/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estadoDiagnosticoId }) }),
    listarHistorial: (id) => pedir<EventoDeDiagnostico[]>(`/diagnosticos/${id}/historial`),

    /*
     * #57. `POST` y no `PATCH`: aprobar no es editar un campo, es ejecutar una acción de negocio con
     * su propia regla, su propia auditoría obligatoria y su propio permiso.
     */
    aprobar: (id) => pedir<Diagnostico>(`/diagnosticos/${id}/aprobar`, { method: 'POST' }),

    // #58. `POST` por lo mismo que la aprobación: es una acción de negocio, no la edición de un campo.
    registrarRechazo: (id, motivo) => pedir<Diagnostico>(`/diagnosticos/${id}/rechazar`, { method: 'POST', body: JSON.stringify({ motivo }) })
};
