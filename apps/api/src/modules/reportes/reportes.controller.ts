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
}
