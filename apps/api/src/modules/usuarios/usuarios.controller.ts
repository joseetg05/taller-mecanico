import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { UsuariosService } from './usuarios.service';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CambiarEstadoUsuarioDto } from './dto/cambiar-estado-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('usuarios')
export class UsuariosController {
    constructor(private readonly usuariosService: UsuariosService) {}

    @RequierePermiso('usuarios/consultar')
    @Get()
    listar() {
        return this.usuariosService.listar();
    }

    @RequierePermiso('usuarios/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.usuariosService.obtener(id);
    }

    @RequierePermiso('usuarios/registrar')
    @Post()
    crear(@Body() datos: CrearUsuarioDto) {
        return this.usuariosService.crear(datos);
    }

    @RequierePermiso('usuarios/modificar')
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarUsuarioDto) {
        return this.usuariosService.actualizar(id, cambios);
    }

    /**
     * Baja lógica. Endpoint aparte del PATCH general porque va por
     * `sp_Usuarios_CambiarEstado`, que sólo puede tocar `Estado`: activar o desactivar
     * no puede cambiar de paso el rol ni la contraseña.
     */
    @RequierePermiso('usuarios/desactivar')
    @Patch(':id/estado')
    cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoUsuarioDto) {
        return this.usuariosService.cambiarEstado(id, datos.activo);
    }

    @RequierePermiso('usuarios/desactivar')
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.usuariosService.eliminar(id);
    }
}
