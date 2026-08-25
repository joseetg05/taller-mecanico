import {
    CategoriaDeOrdenes,
    ClienteConVisitas,
    FacturaPendiente,
    ServicioMasSolicitado,
    VehiculoPorMarcaYModelo,
    VentaPorCategoria,
    VentaPorPeriodo,
    IngresoPorServicio,
    IngresoPorProducto,
    VehiculosEnTaller
} from '@/types';
import { ReportesService } from '../contratos';
import { pedir } from './cliente';

/**
 * Sólo los reportes que este bloque le da pantalla: los tres del #126 (gráficos), los dos que
 * el panel del #127 reusa (PAN-02/PAN-03), y los tres que completa el #291 (ventas del día,
 * ingresos del mes, vehículos en taller). El resto del catálogo (`GET /reportes/catalogo`) no
 * tiene implementación de service todavía — ver docs/DUDAS-121-136.md, sección #126.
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
    vehiculosEnTaller: () => pedir<VehiculosEnTaller>('/reportes/vehiculos-en-taller')
};
