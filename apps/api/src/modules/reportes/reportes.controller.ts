import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { CATALOGO_REPORTES } from './catalogo-reportes';

/**
 * Base de reportes (#121, RF-068 criterio 1: catálogo). Los reportes en sí
 * (`/api/reportes/<ruta>`) los agregan el #122 al #125, cada uno en su propio controlador —
 * este archivo sólo expone la lista.
 */
@ApiTags('Reportes')
@ApiErroresDeSesion()
@Controller('reportes')
export class ReportesController {
    @RequierePermiso('reportes/consultar')
    @ApiOperation({ summary: 'Catálogo de los 21 reportes (REP-01 a REP-21)', description: 'Los que todavía no tienen `ruta` no están implementados; el front los muestra deshabilitados.' })
    @Get('catalogo')
    catalogo() {
        return CATALOGO_REPORTES;
    }
}
