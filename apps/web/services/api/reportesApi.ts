import {
    CategoriaDeOrdenes,
    ClienteConVisitas,
    FacturaPendiente,
    FilaDeReporte,
    FiltroDeReporte,
    HistorialCompletoVehiculo,
    IngresoPorProducto,
    IngresoPorServicio,
    ReporteDelCatalogo,
    ServicioMasSolicitado,
    VehiculoPorMarcaYModelo,
    VehiculosEnTaller,
    VentaPorCategoria,
    VentaPorPeriodo
} from '@/types';
import { ReportesService } from '../contratos';
import { ErrorHttp, pedir, URL_API } from './cliente';

/** `?desde=...&hasta=...` etc., saltándose lo que no venga (mismo criterio que otros services). */
function comoQueryString(filtro: FiltroDeReporte): string {
    const params = new URLSearchParams();

    if (filtro.desde) params.set('desde', filtro.desde);
    if (filtro.hasta) params.set('hasta', filtro.hasta);
    if (filtro.pagina) params.set('pagina', String(filtro.pagina));
    if (filtro.tamanioPagina) params.set('tamanioPagina', String(filtro.tamanioPagina));

    const texto = params.toString();

    return texto ? `?${texto}` : '';
}

/**
 * Los reportes que este bloque le da pantalla: los tres del #126 (gráficos), los dos que el panel
 * del #127 reusa (PAN-02/PAN-03), los tres que completa el #291 (ventas del día, ingresos del mes,
 * vehículos en taller), y desde el #290 el catálogo completo más una llamada genérica
 * (`obtenerFilas`/`descargarCsv`) que sirve para los 18 reportes sin gráfico y el historial de
 * vehículo (REP-21).
 */
export const reportesApi: ReportesService = {
    estadoDeOrdenes: () => pedir<CategoriaDeOrdenes[]>('/reportes/estado-de-ordenes'),
    clientesConMasVisitas: () => pedir<ClienteConVisitas[]>('/reportes/clientes-con-mas-visitas'),
    vehiculosPorMarcaYModelo: () => pedir<VehiculoPorMarcaYModelo[]>('/reportes/vehiculos-por-marca-y-modelo'),
    ventasPorCategoria: () => pedir<VentaPorCategoria[]>('/reportes/ventas-por-categoria'),
    serviciosMasSolicitados: () => pedir<ServicioMasSolicitado[]>('/reportes/servicios-mas-solicitados'),
    facturasPendientesDePago: () => pedir<FacturaPendiente[]>('/reportes/facturas-pendientes-de-pago'),
    ventasPorPeriodo: (desde, hasta) => pedir<VentaPorPeriodo[]>(`/reportes/ventas-por-periodo?desde=${desde}&hasta=${hasta}`),
    ingresosPorServicios: (desde, hasta) => pedir<IngresoPorServicio[]>(`/reportes/ingresos-por-servicios?desde=${desde}&hasta=${hasta}`),
    ingresosPorVentaDeProductos: (desde, hasta) => pedir<IngresoPorProducto[]>(`/reportes/ingresos-por-venta-de-productos?desde=${desde}&hasta=${hasta}`),
    vehiculosEnTaller: () => pedir<VehiculosEnTaller>('/reportes/vehiculos-en-taller'),

    obtenerCatalogo: () => pedir<ReporteDelCatalogo[]>('/reportes/catalogo'),

    obtenerFilas: (ruta, filtro) => pedir<FilaDeReporte[]>(`/reportes/${ruta}${comoQueryString(filtro)}`),

    /*
     * `pedir` asume JSON de punta a punta (lee y tira `response.json()`); el CSV es un archivo,
     * así que este camino habla con `fetch` directo, igual que `pedir` pero devolviendo el blob.
     */
    descargarCsv: async (ruta, filtro) => {
        const query = comoQueryString({ ...filtro });
        const separador = query ? '&' : '?';
        const respuesta = await fetch(`${URL_API}/reportes/${ruta}${query}${separador}formato=csv`, { credentials: 'include' });

        if (!respuesta.ok) {
            throw new ErrorHttp(`Error ${respuesta.status} al exportar el reporte.`, respuesta.status);
        }

        return respuesta.blob();
    },

    historialVehiculo: (vehiculoId) => pedir<HistorialCompletoVehiculo>(`/reportes/historial-vehiculo/${vehiculoId}`)
};
