import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { TiposIdentificacionesService } from './tiposIdentificaciones.service';
import { CrearTipoIdentificacionDto } from './dto/crear-tipoIdentificacion.dto';
import { ActualizarTipoIdentificacionDto } from './dto/actualizar-tipoIdentificacion.dto';
import { CambiarEstadoTipoIdentificacionDto } from './dto/cambiar-estado-tipoIdentificacion.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('tipos-identificaciones')
export class TiposIdentificacionesController {

    constructor(private readonly tiposIdentificacionesService: TiposIdentificacionesService) {}

    @RequierePermiso('catalogos/consultar')
    @Get()
    listar() {
        return this.tiposIdentificacionesService.listar();
    }

    @RequierePermiso('catalogos/registrar')
    @Post()
    crear(@Body() datos: CrearTipoIdentificacionDto) {
        return this.tiposIdentificacionesService.crear(datos);
    }

    @RequierePermiso('catalogos/registrar')
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ActualizarTipoIdentificacionDto
) {
        return this.tiposIdentificacionesService.actualizar(id, datos);
    }

    @RequierePermiso('catalogos/desactivar')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoTipoIdentificacionDto
    ) {
        return this.tiposIdentificacionesService.cambiarEstado(id, datos);
    }

    @RequierePermiso('catalogos/desactivar')
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.tiposIdentificacionesService.eliminar(id);
    }
}