import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { UsuariosService } from './usuarios.service';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';

@Controller('usuarios')
export class UsuariosController {
    constructor(private readonly usuariosService: UsuariosService) {}

    @Get()
    listar() {
        return this.usuariosService.listar();
    }

    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.usuariosService.obtener(id);
    }

    @Post()
    crear(@Body() datos: CrearUsuarioDto) {
        return this.usuariosService.crear(datos);
    }

    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarUsuarioDto) {
        return this.usuariosService.actualizar(id, cambios);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.usuariosService.eliminar(id);
    }
}
