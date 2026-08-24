import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { BitacorasService } from './bitacoras.service';
import { ConsultarBitacoraDto } from './dto/consultar-bitacora.dto';

/**
 * Consulta y filtro de la bitácora de auditoría (#129, AUD-02, AUD-03). Es de sólo
 * lectura: la escritura la resuelve `BitacorasService.registrar`/`registrarObligatorio`
 * desde cada módulo (§7.3 de la guía técnica), nunca desde este controlador.
 */
@ApiTags('Auditoría')
@ApiErroresDeSesion()
@Controller('auditoria')
export class BitacorasController {
    constructor(private readonly bitacoras: BitacorasService) {}

    @RequierePermiso('auditoria/consultar')
    @ApiOperation({ summary: 'Consultar y filtrar la bitácora de auditoría', description: 'Filtros por usuario, módulo, acción y fecha (AUD-03), con búsqueda, orden y paginación.' })
    @Get()
    listar(@Query() consulta: ConsultarBitacoraDto) {
        return this.bitacoras.listar(consulta);
    }

    @RequierePermiso('auditoria/consultar')
    @ApiOperation({ summary: 'Módulos ya auditados', description: 'Para poblar el filtro de módulo sin hardcodear la lista en el front.' })
    @Get('modulos')
    listarModulos() {
        return this.bitacoras.listarModulos();
    }

    @RequierePermiso('auditoria/consultar')
    @ApiOperation({ summary: 'Acciones ya auditadas', description: 'Opcionalmente acotadas a un módulo con ?modulo=.' })
    @Get('acciones')
    listarAcciones(@Query('modulo') modulo?: string) {
        return this.bitacoras.listarAcciones(modulo);
    }
}
