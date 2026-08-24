import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { direccionIpDe } from '../../common/direccion-ip';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { ConfiguracionService, PERMISO_ADMINISTRAR } from './configuracion.service';
import { ActualizarConfiguracionDto } from './dto/actualizar-configuracion.dto';

/**
 * Configuración general del taller (#130-#132, CFG-01 a CFG-06).
 *
 * Una sola clave de permiso, `configuracion/administrar`, para leer y escribir: RF-073 lo
 * describe como una pantalla de administración, no una de consulta abierta — no hay un caso
 * de uso que pida ver la configuración sin poder tocarla.
 */
@ApiTags('Configuración')
@ApiErroresDeSesion()
@Controller('configuracion')
export class ConfiguracionController {
    constructor(private readonly configuracionService: ConfiguracionService) {}

    @RequierePermiso(PERMISO_ADMINISTRAR)
    @ApiOperation({ summary: 'Obtener la configuración general del taller' })
    @Get()
    obtener() {
        return this.configuracionService.obtener();
    }

    @RequierePermiso(PERMISO_ADMINISTRAR)
    @ApiOperation({ summary: 'Modificar la configuración general del taller', description: 'Parcial: los campos ausentes conservan su valor.' })
    @Patch()
    actualizar(@Body() cambios: ActualizarConfiguracionDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.configuracionService.actualizar(cambios, actual, direccionIpDe(peticion));
    }
}
