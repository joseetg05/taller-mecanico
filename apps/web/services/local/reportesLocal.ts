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
import { demora } from './almacen';

/**
 * Mock con datos fijos de ejemplo — el mock no tiene órdenes, clientes, ventas ni facturas con
 * historial suficiente para agregarlos de verdad, así que no intenta derivar estos números de
 * otro `xxxLocal.ts` (sería un cálculo que nadie pide verificar en el mock y que se desincroniza
 * fácil). Sólo cubre lo que #126/#127 le dan pantalla.
 */
const ESTADO_DE_ORDENES: CategoriaDeOrdenes[] = [
    { categoria: 'Pendiente', cantidad: 3 },
    { categoria: 'Atrasada', cantidad: 1 },
    { categoria: 'Finalizada', cantidad: 5 }
];

const CLIENTES_CON_MAS_VISITAS: ClienteConVisitas[] = [
    { clienteId: 1, cliente: 'Taller Hermanos S.A.', visitas: 8 },
    { clienteId: 2, cliente: 'María Fernández', visitas: 3 }
];

const VEHICULOS_POR_MARCA_Y_MODELO: VehiculoPorMarcaYModelo[] = [
    { marcaId: 1, marca: 'Toyota', modeloId: 1, modelo: 'Corolla', cantidadVehiculos: 2 },
    { marcaId: 2, marca: 'Hyundai', modeloId: 2, modelo: 'Tucson', cantidadVehiculos: 1 }
];

const VENTAS_POR_CATEGORIA: VentaPorCategoria[] = [
    { categoriaId: 1, categoria: 'Eléctrico', cantidadVendida: 3, totalVendido: 150000 },
    { categoriaId: 2, categoria: 'Frenos', cantidadVendida: 5, totalVendido: 90000 }
];

const SERVICIOS_MAS_SOLICITADOS: ServicioMasSolicitado[] = [
    { servicioId: 1, servicio: 'Diagnóstico por escáner', vecesSolicitado: 4, cantidadTotal: 6 },
    { servicioId: 2, servicio: 'Cambio de aceite', vecesSolicitado: 2, cantidadTotal: 2 }
];

const FACTURAS_PENDIENTES: FacturaPendiente[] = [
    { facturaId: 1, codigo: 'FAC-2026-0002', fechaHora: new Date().toISOString(), cliente: 'Taller Hermanos S.A.', total: 33900, saldoPendiente: 33900, estado: 'Pendiente', diasDesdeEmision: 0 }
];

/** #291. El mock no tiene ventas ni facturas con historial real: se devuelve vacío/cero a propósito. */
const VENTAS_POR_PERIODO: VentaPorPeriodo[] = [];
const INGRESOS_POR_SERVICIOS: IngresoPorServicio[] = [];
const INGRESOS_POR_VENTA_DE_PRODUCTOS: IngresoPorProducto[] = [];
const VEHICULOS_EN_TALLER: VehiculosEnTaller = { cantidad: 0 };

export const reportesLocal: ReportesService = {
    estadoDeOrdenes: () => demora(ESTADO_DE_ORDENES),
    clientesConMasVisitas: () => demora(CLIENTES_CON_MAS_VISITAS),
    vehiculosPorMarcaYModelo: () => demora(VEHICULOS_POR_MARCA_Y_MODELO),
    ventasPorCategoria: () => demora(VENTAS_POR_CATEGORIA),
    serviciosMasSolicitados: () => demora(SERVICIOS_MAS_SOLICITADOS),
    facturasPendientesDePago: () => demora(FACTURAS_PENDIENTES),
    ventasPorPeriodo: () => demora(VENTAS_POR_PERIODO),
    ingresosPorServicios: () => demora(INGRESOS_POR_SERVICIOS),
    ingresosPorVentaDeProductos: () => demora(INGRESOS_POR_VENTA_DE_PRODUCTOS),
    vehiculosEnTaller: () => demora(VEHICULOS_EN_TALLER)
};
