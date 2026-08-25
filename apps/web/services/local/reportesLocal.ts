import {
    CategoriaDeOrdenes,
    ClienteConVisitas,
    FacturaPendiente,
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
import { ErrorDeNegocio, ReportesService } from '../contratos';
import { demora } from './almacen';

/**
 * #290: mismo catálogo que `apps/api/src/modules/reportes/catalogo-reportes.ts`. Se duplica acá
 * (no se importa del backend: el mock del front no depende del código del API) para que el
 * listado de `/reportes` también funcione en modo local, sin `NEXT_PUBLIC_API_URL`.
 */
const CATALOGO_REPORTES_LOCAL: ReporteDelCatalogo[] = [
    { codigo: 'REP-01', nombre: 'Trabajos realizados por período', descripcion: 'Trabajos (órdenes) realizados en un rango de fechas.', tiquete: 122, ruta: 'trabajos-por-periodo', tieneGrafico: false },
    { codigo: 'REP-02', nombre: 'Trabajos realizados por mecánico', descripcion: 'Trabajos realizados por cada mecánico.', tiquete: 122, ruta: 'trabajos-por-mecanico', tieneGrafico: false },
    { codigo: 'REP-03', nombre: 'Horas trabajadas por empleado', descripcion: 'Horas trabajadas por empleado.', tiquete: 122, ruta: 'horas-por-empleado', tieneGrafico: false },
    { codigo: 'REP-04', nombre: 'Servicios más solicitados', descripcion: 'Los servicios más solicitados.', tiquete: 122, ruta: 'servicios-mas-solicitados', tieneGrafico: false },
    { codigo: 'REP-05', nombre: 'Vehículos por marca y modelo', descripcion: 'Vehículos atendidos por marca y modelo.', tiquete: 123, ruta: 'vehiculos-por-marca-y-modelo', tieneGrafico: false },
    { codigo: 'REP-06', nombre: 'Clientes con más visitas', descripcion: 'Clientes con mayor cantidad de visitas.', tiquete: 123, ruta: 'clientes-con-mas-visitas', tieneGrafico: false },
    { codigo: 'REP-07', nombre: 'Clientes con mayor facturación', descripcion: 'Clientes con mayor facturación.', tiquete: 123, ruta: 'clientes-con-mayor-facturacion', tieneGrafico: false },
    { codigo: 'REP-08', nombre: 'Ventas por período', descripcion: 'Ventas en un rango de fechas.', tiquete: 124, ruta: 'ventas-por-periodo', tieneGrafico: false },
    { codigo: 'REP-09', nombre: 'Ventas por vendedor', descripcion: 'Ventas por vendedor.', tiquete: 124, ruta: 'ventas-por-vendedor', tieneGrafico: false },
    { codigo: 'REP-10', nombre: 'Ventas por categoría', descripcion: 'Ventas por categoría de producto.', tiquete: 124, ruta: 'ventas-por-categoria', tieneGrafico: false },
    { codigo: 'REP-11', nombre: 'Productos más vendidos', descripcion: 'Los productos más vendidos.', tiquete: 124, ruta: 'productos-mas-vendidos', tieneGrafico: false },
    { codigo: 'REP-12', nombre: 'Productos con poca existencia', descripcion: 'Productos con poca existencia.', tiquete: 124, ruta: 'productos-con-poca-existencia', tieneGrafico: false },
    { codigo: 'REP-13', nombre: 'Productos sin movimiento', descripcion: 'Productos sin movimiento.', tiquete: 124, ruta: 'productos-sin-movimiento', tieneGrafico: false },
    { codigo: 'REP-14', nombre: 'Compras por proveedor', descripcion: 'Compras por proveedor.', tiquete: 125, ruta: 'compras-por-proveedor', tieneGrafico: false },
    { codigo: 'REP-15', nombre: 'Ingresos por servicios', descripcion: 'Ingresos generados por servicios.', tiquete: 125, ruta: 'ingresos-por-servicios', tieneGrafico: false },
    { codigo: 'REP-16', nombre: 'Ingresos por venta de productos', descripcion: 'Ingresos por venta de productos.', tiquete: 125, ruta: 'ingresos-por-venta-de-productos', tieneGrafico: false },
    { codigo: 'REP-17', nombre: 'Facturas pendientes de pago', descripcion: 'Facturas pendientes de pago.', tiquete: 125, ruta: 'facturas-pendientes-de-pago', tieneGrafico: false },
    { codigo: 'REP-18', nombre: 'Utilidad estimada por producto', descripcion: 'Utilidad estimada por producto.', tiquete: 125, ruta: 'utilidad-estimada-por-producto', tieneGrafico: false },
    { codigo: 'REP-19', nombre: 'Utilidad estimada por orden', descripcion: 'Utilidad estimada por orden de trabajo.', tiquete: 125, ruta: 'utilidad-estimada-por-orden', tieneGrafico: false },
    { codigo: 'REP-20', nombre: 'Estado de órdenes', descripcion: 'Órdenes pendientes, atrasadas y finalizadas.', tiquete: 125, ruta: 'estado-de-ordenes', tieneGrafico: false },
    { codigo: 'REP-21', nombre: 'Historial completo de vehículo', descripcion: 'Historial completo de un vehículo: servicios, diagnósticos, repuestos y kilometrajes.', tiquete: 123, ruta: 'historial-vehiculo', tieneGrafico: false }
];

/** Sólo el vehículo 1 del resto de los mocks tiene historial de ejemplo. */
const HISTORIAL_VEHICULO_LOCAL: HistorialCompletoVehiculo = {
    vehiculoId: 1,
    placa: 'ABC-123',
    marca: 'Toyota',
    modelo: 'Corolla',
    kilometrajeActual: 45000,
    cliente: 'Taller Hermanos S.A.',
    recepciones: [{ recepcionId: 1, codigo: 'REC-2026-0001', fechaHoraIngreso: new Date().toISOString(), kilometraje: 45000, motivoVisita: 'Cambio de aceite' }],
    diagnosticos: [{ diagnosticoId: 1, fechaHora: new Date().toISOString(), problemasEncontrados: 'Frenos gastados', estado: 'Finalizado' }],
    servicios: [{ servicioId: 1, nombre: 'Cambio de aceite', ordenTrabajo: 'OT-2026-0001', fecha: new Date().toISOString() }],
    repuestos: [{ productoId: 1, nombre: 'Filtro de aceite', cantidad: 1, ordenTrabajo: 'OT-2026-0001', fecha: new Date().toISOString() }]
};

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
    vehiculosEnTaller: () => demora(VEHICULOS_EN_TALLER),

    obtenerCatalogo: () => demora(CATALOGO_REPORTES_LOCAL),

    // El mock no reproduce los 18 procedimientos: no hay con qué agregarlos de verdad (mismo
    // criterio que el resto de este archivo, ver el comentario de arriba). Se devuelve vacío
    // — la pantalla genérica ya sabe mostrar "sin datos" en ese caso (criterio 5 del #290).
    obtenerFilas: () => demora([]),

    descargarCsv: () => {
        throw new ErrorDeNegocio('Exportar a CSV no está disponible en el modo de datos local.');
    },

    historialVehiculo: (vehiculoId) => (vehiculoId === HISTORIAL_VEHICULO_LOCAL.vehiculoId ? demora(HISTORIAL_VEHICULO_LOCAL) : Promise.reject(new ErrorDeNegocio('El vehículo no existe.')))
};
