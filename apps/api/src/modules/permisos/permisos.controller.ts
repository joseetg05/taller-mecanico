import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { PermisosService } from './permisos.service';
import { ActualizarPermisoDto } from './dto/actualizar-permiso.dto';
import { ConsultarPermisosDto } from './dto/consultar-permisos.dto';
import { CrearPermisoDto } from './dto/crear-permiso.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('permisos')
export class PermisosController {
    constructor(private readonly permisosService: PermisosService) {}

    /** Devuelve la página pedida y el total; el SP resuelve búsqueda, orden y paginación. */
    @RequierePermiso('permisos/consultar')
    @Get()
    listar(@Query() consulta: ConsultarPermisosDto) {
        return this.permisosService.listar(consulta);
    }

    @RequierePermiso('permisos/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.permisosService.obtener(id);
    }

    @RequierePermiso('permisos/registrar')
    @Post()
    crear(@Body() datos: CrearPermisoDto) {
        return this.permisosService.crear(datos);
    }

    @RequierePermiso('permisos/modificar')
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarPermisoDto) {
        return this.permisosService.actualizar(id, cambios);
    }

    @RequierePermiso('permisos/desactivar')
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.permisosService.eliminar(id);
    }
}
