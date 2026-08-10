import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { RolesService } from './roles.service';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';

@Controller('roles')
export class RolesController {
    constructor(private readonly rolesService: RolesService) {}

    @Get()
    listar() {
        return this.rolesService.listar();
    }

    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.rolesService.obtener(id);
    }

    @Post()
    crear(@Body() datos: CrearRolDto) {
        return this.rolesService.crear(datos);
    }

    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarRolDto) {
        return this.rolesService.actualizar(id, cambios);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.rolesService.eliminar(id);
    }
}
