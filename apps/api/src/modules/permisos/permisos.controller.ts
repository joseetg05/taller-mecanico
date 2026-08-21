import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { PermisosService } from './permisos.service';
import { ActualizarPermisoDto } from './dto/actualizar-permiso.dto';
import { ConsultarPermisosDto } from './dto/consultar-permisos.dto';
import { CrearPermisoDto } from './dto/crear-permiso.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

@ApiTags('Permisos')
@ApiErroresDeSesion()
@Controller('permisos')
export class PermisosController {
    constructor(private readonly permisosService: PermisosService) {}

    /** Devuelve la página pedida y el total; el SP resuelve búsqueda, orden y paginación. */
    @RequierePermiso('permisos/consultar')
    @ApiOperation({ summary: 'Listar el catálogo de permisos', description: 'Las claves con el formato modulo/pantalla que el guard valida en cada petición.' })
    @Get()
    listar(@Query() consulta: ConsultarPermisosDto) {
        return this.permisosService.listar(consulta);
    }

    @RequierePermiso('permisos/consultar')
    @ApiOperation({ summary: 'Obtener una clave de permiso' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.permisosService.obtener(id);
    }

    @RequierePermiso('permisos/registrar')
    @ApiOperation({ summary: 'Registrar una clave de permiso' })
    @Post()
    crear(@Body() datos: CrearPermisoDto) {
        return this.permisosService.crear(datos);
    }

    @RequierePermiso('permisos/modificar')
    @ApiOperation({ summary: 'Modificar una clave de permiso' })
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarPermisoDto) {
        return this.permisosService.actualizar(id, cambios);
    }

    @RequierePermiso('permisos/desactivar')
    @ApiOperation({ summary: 'Eliminar una clave de permiso', description: 'Rechaza el borrado si algún rol la usa.' })
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.permisosService.eliminar(id);
    }
}
