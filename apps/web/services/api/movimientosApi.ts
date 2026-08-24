import { AlertaDeInventario, ProductoBajoMinimo, KardexDeProducto, FiltrosDeKardex, AutorizacionDeNegativo, ExistenciaDeProducto, FiltrosDeMovimientos, MovimientoDeInventario, TipoDeMovimiento } from '@/types';
import { MovimientosService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: Record<string, string | number | undefined>): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const movimientosApi: MovimientosService = {
    listarTipos: () => pedir<TipoDeMovimiento[]>('/inventario/tipos-movimiento'),

    /* #91. El mismo endpoint da el conteo del panel y el detalle: su largo es el indicador. */
    listarBajoMinimo: () => pedir<ProductoBajoMinimo[]>('/inventario/bajo-minimo'),

    /* #92. `sinPaginar` es para el export: baja lo filtrado, no la página que se está viendo. */
    consultarKardex: (filtros) =>
        pedir<KardexDeProducto>(
            `/inventario/kardex${consulta({
                productoId: filtros.productoId,
                bodegaId: filtros.bodegaId,
                tipoMovimientoId: filtros.tipoMovimientoId,
                desde: filtros.desde,
                hasta: filtros.hasta,
                pagina: filtros.pagina,
                tamanioPagina: filtros.tamanioPagina,
                sinPaginar: filtros.sinPaginar ? 'true' : undefined
            })}`
        ),

    listar: (filtros: FiltrosDeMovimientos = {}) => pedir<MovimientoDeInventario[]>(`/inventario/movimientos${consulta({ ...filtros })}`),

    listarExistencias: (productoId, bodegaId) => pedir<ExistenciaDeProducto[]>(`/inventario/existencias${consulta({ productoId, bodegaId })}`),

    registrar: (datos) => pedir<MovimientoDeInventario>('/inventario/movimientos', { method: 'POST', body: JSON.stringify(datos) }),

    /* #93. El motivo es obligatorio y la autorización sale del permiso de la sesión, no del cuerpo. */
    autorizarNegativo: (datos) => pedir<MovimientoDeInventario>('/inventario/autorizar-negativo', { method: 'POST', body: JSON.stringify(datos) }),

    /* #88. Endpoints aparte del movimiento general: **son dos hechos distintos del negocio**. */
    registrarAjuste: (datos) => pedir<MovimientoDeInventario>('/inventario/ajustes', { method: 'POST', body: JSON.stringify(datos) }),
    registrarDanio: (datos) => pedir<MovimientoDeInventario>('/inventario/danios', { method: 'POST', body: JSON.stringify(datos) }),

    /* #89. Devuelve **las dos filas** del par, no una. */
    registrarTraslado: (datos) => pedir<MovimientoDeInventario[]>('/inventario/traslados', { method: 'POST', body: JSON.stringify(datos) }),

    /* #90. El usuario **no viaja**: la API lo toma de la sesión, o se podría leer el buzón de otro. */
    listarAlertas: (soloNoLeidas = false) => pedir<AlertaDeInventario[]>(`/inventario/alertas${soloNoLeidas ? '?soloNoLeidas=true' : ''}`),

    marcarAlertaLeida: (id) => pedir<AlertaDeInventario[]>(`/inventario/alertas/${id}/leida`, { method: 'PATCH' })
};
