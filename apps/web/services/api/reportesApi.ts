import { CategoriaDeOrdenes, ClienteConVisitas, FacturaPendiente, ServicioMasSolicitado, VehiculoPorMarcaYModelo, VentaPorCategoria } from '@/types';
import { ReportesService } from '../contratos';
import { pedir } from './cliente';

/**
 * Sólo los reportes que este bloque le da pantalla: los tres del #126 (gráficos) y los dos que
 * el panel del #127 reusa (PAN-02/PAN-03). El resto del catálogo (`GET /reportes/catalogo`) no
 * tiene implementación de service todavía — ver docs/DUDAS-121-136.md, sección #126.
 */
export const reportesApi: ReportesService = {
    estadoDeOrdenes: () => pedir<CategoriaDeOrdenes[]>('/reportes/estado-de-ordenes'),
    clientesConMasVisitas: () => pedir<ClienteConVisitas[]>('/reportes/clientes-con-mas-visitas'),
    vehiculosPorMarcaYModelo: () => pedir<VehiculoPorMarcaYModelo[]>('/reportes/vehiculos-por-marca-y-modelo'),
    ventasPorCategoria: () => pedir<VentaPorCategoria[]>('/reportes/ventas-por-categoria'),
    serviciosMasSolicitados: () => pedir<ServicioMasSolicitado[]>('/reportes/servicios-mas-solicitados'),
    facturasPendientesDePago: () => pedir<FacturaPendiente[]>('/reportes/facturas-pendientes-de-pago')
};
