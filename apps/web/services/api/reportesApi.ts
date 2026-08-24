import { CategoriaDeOrdenes, ClienteConVisitas, VehiculoPorMarcaYModelo } from '@/types';
import { ReportesService } from '../contratos';
import { pedir } from './cliente';

/**
 * Sólo los tres reportes con gráfico del #126. El resto del catálogo (`GET /reportes/catalogo`)
 * no tiene implementación de service todavía — ver docs/DUDAS-121-136.md, sección #126.
 */
export const reportesApi: ReportesService = {
    estadoDeOrdenes: () => pedir<CategoriaDeOrdenes[]>('/reportes/estado-de-ordenes'),
    clientesConMasVisitas: () => pedir<ClienteConVisitas[]>('/reportes/clientes-con-mas-visitas'),
    vehiculosPorMarcaYModelo: () => pedir<VehiculoPorMarcaYModelo[]>('/reportes/vehiculos-por-marca-y-modelo')
};
