import { Controller, Get, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { enviarCsv } from '../../common/exportacion-csv';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { CATALOGO_REPORTES } from './catalogo-reportes';
import { FiltroReporteDto } from './dto/filtro-reporte.dto';
import { ReportesService } from './reportes.service';

/**
 * Base de reportes (#121) y REP-01 a REP-04 (#122).
 *
 * El `formato=csv` de `FiltroReporteDto` decide si la respuesta es JSON (por omisión) o un
 * archivo descargable — mismo filtro, mismo procedimiento, sólo cambia cómo se entrega.
 */
@ApiTags('Reportes')
@ApiErroresDeSesion()
@Controller('reportes')
export class ReportesController {
    constructor(private readonly reportesService: ReportesService) {}

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'Catálogo de los 21 reportes (REP-01 a REP-21)', description: 'Los que todavía no tienen `ruta` no están implementados; el front los muestra deshabilitados.' })
    @Get('catalogo')
    catalogo() {
        return CATALOGO_REPORTES;
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-01: trabajos realizados por período', description: 'Órdenes de trabajo en el rango de fechas, excluyendo las canceladas.' })
    @Get('trabajos-por-periodo')
    async trabajosPorPeriodo(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.trabajosPorPeriodo(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'trabajos-por-periodo', ['Código', 'Fecha de apertura', 'Cliente', 'Placa', 'Estado'], filas.map((f) => [f.codigo, f.fechaApertura, f.cliente, f.placa, f.estado]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-02: trabajos realizados por mecánico', description: 'Órdenes distintas atendidas por cada mecánico, excluyendo la orden y la actividad canceladas.' })
    @Get('trabajos-por-mecanico')
    async trabajosPorMecanico(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.trabajosPorMecanico(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'trabajos-por-mecanico', ['Mecánico', 'Trabajos realizados'], filas.map((f) => [f.mecanico, f.trabajosRealizados]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-03: horas trabajadas por empleado', description: 'Suma de horas registradas, excluyendo la actividad cancelada.' })
    @Get('horas-por-empleado')
    async horasPorEmpleado(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.horasPorEmpleado(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'horas-por-empleado', ['Empleado', 'Horas trabajadas'], filas.map((f) => [f.empleado, f.horasTrabajadas]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-04: servicios más solicitados', description: 'Cuántas órdenes (no canceladas) pidieron cada servicio, con la cantidad total.' })
    @Get('servicios-mas-solicitados')
    async serviciosMasSolicitados(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.serviciosMasSolicitados(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'servicios-mas-solicitados', ['Servicio', 'Veces solicitado', 'Cantidad total'], filas.map((f) => [f.servicio, f.vecesSolicitado, f.cantidadTotal]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-05: vehículos por marca y modelo', description: 'Vehículos activos, agrupados por marca y modelo.' })
    @Get('vehiculos-por-marca-y-modelo')
    async vehiculosPorMarcaYModelo(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.vehiculosPorMarcaYModelo();

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'vehiculos-por-marca-y-modelo', ['Marca', 'Modelo', 'Cantidad de vehículos'], filas.map((f) => [f.marca, f.modelo, f.cantidadVehiculos]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-06: clientes con más visitas', description: 'Cantidad de recepciones (visitas al taller) por cliente.' })
    @Get('clientes-con-mas-visitas')
    async clientesConMasVisitas(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.clientesConMasVisitas(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'clientes-con-mas-visitas', ['Cliente', 'Visitas'], filas.map((f) => [f.cliente, f.visitas]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-07: clientes con mayor facturación', description: 'Suma de facturas por cliente, excluyendo las anuladas.' })
    @Get('clientes-con-mayor-facturacion')
    async clientesConMayorFacturacion(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.clientesConMayorFacturacion(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'clientes-con-mayor-facturacion', ['Cliente', 'Total facturado', 'Cantidad de facturas'], filas.map((f) => [f.cliente, f.totalFacturado, f.cantidadFacturas]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-21: historial completo de vehículo', description: 'Recepciones (con su kilometraje), diagnósticos, servicios y repuestos de un vehículo.' })
    @Get('historial-vehiculo/:vehiculoId')
    historialVehiculo(@Param('vehiculoId', ParseIntPipe) vehiculoId: number) {
        return this.reportesService.historialVehiculo(vehiculoId);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-08: ventas por período', description: 'Ventas en el rango de fechas, excluyendo las anuladas.' })
    @Get('ventas-por-periodo')
    async ventasPorPeriodo(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.ventasPorPeriodo(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'ventas-por-periodo', ['Código', 'Fecha', 'Cliente', 'Total'], filas.map((f) => [f.codigo, f.fechaHora, f.cliente, f.total]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-09: ventas por vendedor', description: 'Cantidad y total vendido por cada vendedor, excluyendo las ventas anuladas.' })
    @Get('ventas-por-vendedor')
    async ventasPorVendedor(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.ventasPorVendedor(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'ventas-por-vendedor', ['Vendedor', 'Cantidad de ventas', 'Total vendido'], filas.map((f) => [f.vendedor, f.cantidadVentas, f.totalVendido]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-10: ventas por categoría', description: 'Cantidad y total vendido por categoría de producto, excluyendo las ventas anuladas.' })
    @Get('ventas-por-categoria')
    async ventasPorCategoria(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.ventasPorCategoria(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'ventas-por-categoria', ['Categoría', 'Cantidad vendida', 'Total vendido'], filas.map((f) => [f.categoria, f.cantidadVendida, f.totalVendido]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-11: productos más vendidos', description: 'Cantidad y total vendido por producto, excluyendo las ventas anuladas.' })
    @Get('productos-mas-vendidos')
    async productosMasVendidos(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.productosMasVendidos(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'productos-mas-vendidos', ['Producto', 'Cantidad vendida', 'Total vendido'], filas.map((f) => [f.producto, f.cantidadVendida, f.totalVendido]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-12: productos con poca existencia', description: 'Productos activos cuya existencia total (todas las bodegas) está en o por debajo de su existencia mínima.' })
    @Get('productos-con-poca-existencia')
    async productosConPocaExistencia(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.productosConPocaExistencia();

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'productos-con-poca-existencia', ['Producto', 'Existencia mínima', 'Existencia total'], filas.map((f) => [f.producto, f.existenciaMinima, f.existenciaTotal]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-13: productos sin movimiento', description: 'Productos activos sin ninguna fila en MovimientosInventario dentro del rango (o nunca, si no se manda rango).' })
    @Get('productos-sin-movimiento')
    async productosSinMovimiento(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.productosSinMovimiento(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'productos-sin-movimiento', ['Producto'], filas.map((f) => [f.producto]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-14: compras por proveedor', description: 'Cantidad y total comprado por proveedor, excluyendo las compras anuladas.' })
    @Get('compras-por-proveedor')
    async comprasPorProveedor(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.comprasPorProveedor(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'compras-por-proveedor', ['Proveedor', 'Cantidad de compras', 'Total comprado'], filas.map((f) => [f.proveedor, f.cantidadCompras, f.totalComprado]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-15: ingresos por servicios', description: 'Ingreso facturado por servicio, excluyendo facturas anuladas.' })
    @Get('ingresos-por-servicios')
    async ingresosPorServicios(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.ingresosPorServicios(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'ingresos-por-servicios', ['Servicio', 'Cantidad facturada', 'Total de ingresos'], filas.map((f) => [f.servicio, f.cantidadFacturada, f.totalIngresos]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-16: ingresos por venta de productos', description: 'Ingreso facturado por producto, excluyendo facturas anuladas.' })
    @Get('ingresos-por-venta-de-productos')
    async ingresosPorVentaDeProductos(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.ingresosPorVentaDeProductos(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'ingresos-por-venta-de-productos', ['Producto', 'Cantidad facturada', 'Total de ingresos'], filas.map((f) => [f.producto, f.cantidadFacturada, f.totalIngresos]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-17: facturas pendientes de pago', description: 'Facturas con saldo pendiente, excluyendo las anuladas y reembolsadas.' })
    @Get('facturas-pendientes-de-pago')
    async facturasPendientesDePago(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.facturasPendientesDePago(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'facturas-pendientes-de-pago', ['Código', 'Cliente', 'Total', 'Saldo pendiente', 'Días desde emisión'], filas.map((f) => [f.codigo, f.cliente, f.total, f.saldoPendiente, f.diasDesdeEmision]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-18: utilidad estimada por producto', description: '[esquema] Estimada contra el costo de la compra más reciente del producto: no hay costo histórico por venta. null cuando el producto nunca tuvo una compra registrada.' })
    @Get('utilidad-estimada-por-producto')
    async utilidadEstimadaPorProducto(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.utilidadEstimadaPorProducto(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'utilidad-estimada-por-producto', ['Producto', 'Cantidad facturada', 'Precio aplicado', 'Costo unitario estimado', 'Utilidad estimada'], filas.map((f) => [f.producto, f.cantidadFacturada, f.totalPrecioAplicado, f.costoUnitarioEstimado, f.utilidadEstimada]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-19: utilidad estimada por orden', description: '[esquema] El ingreso y el costo de mano de obra son históricos reales; el costo de repuestos se estima contra la compra más reciente del producto.' })
    @Get('utilidad-estimada-por-orden')
    async utilidadEstimadaPorOrden(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.utilidadEstimadaPorOrden(filtro);

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'utilidad-estimada-por-orden', ['Orden', 'Ingreso mano de obra', 'Ingreso repuestos', 'Costo mano de obra', 'Costo repuestos estimado', 'Utilidad estimada'], filas.map((f) => [f.codigo, f.ingresoManoObra, f.ingresoRepuestos, f.costoManoObra, f.costoRepuestosEstimado, f.utilidadEstimada]));
        }

        respuesta.json(filas);
    }

    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'REP-20: estado de órdenes', description: 'Cantidad de órdenes pendientes, atrasadas y finalizadas. Las canceladas quedan fuera de las tres categorías.' })
    @Get('estado-de-ordenes')
    async estadoDeOrdenes(@Query() filtro: FiltroReporteDto, @Res() respuesta: Response) {
        const filas = await this.reportesService.estadoDeOrdenes();

        if (filtro.formato === 'csv') {
            return enviarCsv(respuesta, 'estado-de-ordenes', ['Categoría', 'Cantidad'], filas.map((f) => [f.categoria, f.cantidad]));
        }

        respuesta.json(filas);
    }

    /**
     * #291, PAN-02: "vehículos en taller". Permiso `ordenes/consultar` y no
     * `reportes/consultar`: es el mismo criterio que ya usan "citas de hoy" y "órdenes
     * pendientes y atrasadas" del panel — el dato es de órdenes, no del módulo de reportes.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({ summary: 'Vehículos en taller (#291)', description: 'Vehículos con una orden de trabajo en estado no terminal y sin entrega registrada.' })
    @Get('vehiculos-en-taller')
    vehiculosEnTaller() {
        return this.reportesService.vehiculosEnTaller();
    }
}
