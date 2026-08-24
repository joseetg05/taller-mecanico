/**
 * Catálogo de los 21 reportes de RF-068 (REP-01 a REP-21), tal cual la tabla de casos de uso de
 * `docs/CONTEXTO.MD` §"Reportes". Es el criterio 1 del #121: una pantalla que lista qué reportes
 * hay, no un endpoint por reporte con su propio catálogo hardcodeado en el front.
 *
 * `ruta` es el segmento bajo `/api/reportes/` que expone cada reporte — se completa a medida que
 * cada uno se implementa (#122 a #125); un código sin `ruta` todavía no tiene endpoint y el front
 * lo muestra deshabilitado, no lo oculta (RF-068 promete los 21, y ocultarlos sin avisar sugeriría
 * que nunca van a existir).
 */
export interface ReporteDelCatalogo {
    codigo: string;
    nombre: string;
    descripcion: string;
    /** Bloque del backlog que lo trae, para que quien lo lea sepa a qué PR seguirle el rastro. */
    tiquete: number;
    /** `null` = todavía no implementado. */
    ruta: string | null;
    /** Al menos tres reportes tienen gráfico (RF-069) — el #126 los marca cuando los conecta. */
    tieneGrafico: boolean;
}

export const CATALOGO_REPORTES: ReporteDelCatalogo[] = [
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
    { codigo: 'REP-18', nombre: 'Utilidad estimada por producto', descripcion: 'Utilidad estimada por producto (precio menos costo de compra más reciente — ver docs/DUDAS-121-136.md).', tiquete: 125, ruta: 'utilidad-estimada-por-producto', tieneGrafico: false },
    { codigo: 'REP-19', nombre: 'Utilidad estimada por orden', descripcion: 'Utilidad estimada por orden de trabajo.', tiquete: 125, ruta: 'utilidad-estimada-por-orden', tieneGrafico: false },
    { codigo: 'REP-20', nombre: 'Estado de órdenes', descripcion: 'Órdenes pendientes, atrasadas y finalizadas.', tiquete: 125, ruta: 'estado-de-ordenes', tieneGrafico: false },

    { codigo: 'REP-21', nombre: 'Historial completo de vehículo', descripcion: 'Historial completo de un vehículo: servicios, diagnósticos, repuestos y kilometrajes.', tiquete: 123, ruta: 'historial-vehiculo', tieneGrafico: false }
];
