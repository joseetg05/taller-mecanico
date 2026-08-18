import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { RolesService } from './roles.service';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('roles')
export class RolesController {
    constructor(private readonly rolesService: RolesService) {}

    @RequierePermiso('roles/consultar')
    @Get()
    listar() {
        return this.rolesService.listar();
    }

    @RequierePermiso('roles/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.rolesService.obtener(id);
    }

    @RequierePermiso('roles/registrar')
    @Post()
    crear(@Body() datos: CrearRolDto) {
        return this.rolesService.crear(datos);
    }

    @RequierePermiso('roles/modificar')
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarRolDto) {
        return this.rolesService.actualizar(id, cambios);
    }

    @RequierePermiso('roles/desactivar')
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.rolesService.eliminar(id);
    }
}
