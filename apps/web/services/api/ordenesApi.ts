import { FiltrosDeOrdenes, FiltrosDeOrdenesPaginados, PaginaDeOrdenes, MecanicoAsignable, OrdenDeTrabajo, CatalogoDeLineasDeOrden, CambioDeEstadoDeOrden, EstadoDeOrden } from '@/types';
import { OrdenesService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: FiltrosDeOrdenes = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const ordenesApi: OrdenesService = {
    listar: (filtros) => pedir<OrdenDeTrabajo[]>(`/ordenes${consulta(filtros)}`),
    /** #292: la grilla lazy. Con `pagina`/`tamanioPagina`/`orden`/`busqueda` la API devuelve `{ items, total }`. */
    listarPaginado: (filtros: FiltrosDeOrdenesPaginados = {}) => pedir<PaginaDeOrdenes>(`/ordenes${consulta(filtros as never)}`),
    obtener: (id) => pedir<OrdenDeTrabajo | null>(`/ordenes/${id}`),

    /*
     * #65. El consecutivo, el estado `'Registrada'` y el primer registro del historial los pone el
     * procedimiento. El cliente **no viaja**: se deriva del vehículo.
     */
    crear: (datos) => pedir<OrdenDeTrabajo>('/ordenes', { method: 'POST', body: JSON.stringify(datos) }),

    /*
     * #66. `POST` y no `PATCH`: aprobar es una acción de negocio. Sin cuerpo — el estado destino y la
     * observación del historial los decide el procedimiento.
     */
    aprobar: (id) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/aprobar`, { method: 'POST' }),

    /* #67. `catalogos/mecanicos` y no `mecanicos`: una ruta de un segmento competiría con `/ordenes/:id`. */
    listarMecanicosAsignables: (ordenTrabajoId) =>
        pedir<MecanicoAsignable[]>(`/ordenes/catalogos/mecanicos${ordenTrabajoId ? `?ordenTrabajoId=${ordenTrabajoId}` : ''}`),

    asignarMecanicos: (id, empleadoIds) =>
        pedir<OrdenDeTrabajo>(`/ordenes/${id}/mecanicos`, {
            method: 'PATCH',
            body: JSON.stringify({ mecanicos: empleadoIds.map((empleadoId) => ({ empleadoId })) })
        }),

    /* La confirmación viaja en la petición, no se queda en la pantalla: un `curl` la evadiría. */
    quitarMecanico: (id, empleadoId, confirmado = false) =>
        pedir<OrdenDeTrabajo>(`/ordenes/${id}/mecanicos/${empleadoId}${confirmado ? '?confirmar=true' : ''}`, { method: 'DELETE' }),

    /* #68. `catalogos/lineas` y no `lineas`: una ruta de un segmento competiría con `/ordenes/:id`. */
    listarCatalogoDeLineas: () => pedir<CatalogoDeLineasDeOrden>('/ordenes/catalogos/lineas'),

    agregarServicio: (id, linea) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/servicios`, { method: 'POST', body: JSON.stringify(linea) }),
    agregarRepuesto: (id, linea) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/repuestos`, { method: 'POST', body: JSON.stringify(linea) }),
    quitarServicio: (id, lineaId) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/servicios/${lineaId}`, { method: 'DELETE' }),
    quitarRepuesto: (id, lineaId) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/repuestos/${lineaId}`, { method: 'DELETE' }),

    /* #69. `POST` aunque adentro sea un `UPDATE`: para el usuario es «registrar mi actividad». */
    registrarActividad: (id, datos) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/actividad`, { method: 'POST', body: JSON.stringify(datos) }),

    /*
     * #70. Sin cuerpo: la autorización del criterio 2 la resuelve el servidor con los permisos de la
     * sesión, y qué líneas faltan lo deriva el procedimiento de los movimientos ya registrados.
     */
    consumirRepuestos: (id, bodegaId) =>
        pedir<OrdenDeTrabajo>(`/ordenes/${id}/consumos`, { method: 'POST', body: JSON.stringify(bodegaId ? { bodegaId } : {}) }),

    /* #71. `catalogos/estados` y no `estados`: una ruta de un segmento competiría con `/ordenes/:id`. */
    listarEstados: () => pedir<EstadoDeOrden[]>('/ordenes/catalogos/estados'),
    listarHistorial: (id) => pedir<CambioDeEstadoDeOrden[]>(`/ordenes/${id}/historial`),

    /* `PATCH`: es la edición de un campo con reglas. Aprobar y entregar son `POST` de acción. */
    cambiarEstado: (id, datos) => pedir<OrdenDeTrabajo>(`/ordenes/${id}/estado`, { method: 'PATCH', body: JSON.stringify(datos) })
};
