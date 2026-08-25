import { CatalogosDeCitas, Cita, DisponibilidadDelMecanico, FiltrosDeCitas, FiltrosDeCitasPaginados, PaginaDeCitas } from '@/types';
import { CitasService } from '../contratos';
import { pedir } from './cliente';

/** Los filtros como querystring, saltando los que no vinieron. */
const consulta = (filtros: FiltrosDeCitas = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const citasApi: CitasService = {
    listar: (filtros) => pedir<Cita[]>(`/citas${consulta(filtros)}`),
    /** #292: la pestaña de lista. Con `pagina`/`tamanioPagina`/`orden`/`busqueda` la API devuelve `{ items, total }`. */
    listarPaginado: (filtros: FiltrosDeCitasPaginados = {}) => pedir<PaginaDeCitas>(`/citas${consulta(filtros as never)}`),
    obtener: (id) => pedir<Cita | null>(`/citas/${id}`),
    crear: (datos) => pedir<Cita>('/citas', { method: 'POST', body: JSON.stringify(datos) }),
    listarCatalogos: (citaId) => pedir<CatalogosDeCitas>(`/citas/catalogos${citaId ? `?citaId=${citaId}` : ''}`),

    /*
     * #50. El estado va por su propio endpoint: es el que valida la transición, exige la fecha
     * nueva al reprogramar y el motivo al cancelar. El PATCH general responde 400 si le llega
     * `estadoCitaId`.
     */
    actualizar: (id, cambios) => pedir<Cita>(`/citas/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    cambiarEstado: (id, datos) => pedir<Cita>(`/citas/${id}/estado`, { method: 'PATCH', body: JSON.stringify(datos) }),

    // #51. `GET` porque no cambia nada: es una consulta.
    consultarDisponibilidad: (empleadoId, fechaHora, duracionEstimadaMin, citaId) =>
        pedir<DisponibilidadDelMecanico>(
            `/citas/disponibilidad${consulta({ empleadoId, fechaHora, duracionEstimadaMin, citaId } as never)}`
        )
};
