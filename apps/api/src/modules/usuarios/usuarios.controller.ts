import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { direccionIpDe } from '../../common/direccion-ip';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { UsuariosService } from './usuarios.service';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CambiarEstadoUsuarioDto } from './dto/cambiar-estado-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

@ApiTags('Usuarios')
@ApiErroresDeSesion()
@Controller('usuarios')
export class UsuariosController {
    constructor(private readonly usuariosService: UsuariosService) {}

    @RequierePermiso('usuarios/consultar')
    @ApiOperation({ summary: 'Listar usuarios' })
    @Get()
    listar() {
        return this.usuariosService.listar();
    }

    @RequierePermiso('usuarios/consultar')
    @ApiOperation({ summary: 'Obtener un usuario' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.usuariosService.obtener(id);
    }

    @RequierePermiso('usuarios/registrar')
    @ApiOperation({ summary: 'Registrar un usuario', description: 'La contraseña se guarda con bcrypt y nunca vuelve en la respuesta.' })
    @Post()
    crear(@Body() datos: CrearUsuarioDto) {
        return this.usuariosService.crear(datos);
    }

    @RequierePermiso('usuarios/modificar')
    @ApiOperation({ summary: 'Modificar un usuario', description: 'No acepta el estado: eso va por su propio endpoint. Si la contraseña viaja, el usuario queda desbloqueado en la misma transacción.' })
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarUsuarioDto) {
        return this.usuariosService.actualizar(id, cambios);
    }

    /**
     * Baja lógica. Endpoint aparte del PATCH general porque va por
     * `sp_Usuarios_CambiarEstado`, que sólo puede tocar `Estado`: activar o desactivar
     * no puede cambiar de paso el rol ni la contraseña.
     *
     * El criterio 2 de la #33 nombra `PATCH /api/usuarios/:id`, pero el criterio 6 del
     * mismo tiquete nombra `sp_Usuarios_CambiarEstado`, y ese procedimiento es el que
     * decide la ruta: pasar el estado al PATCH general dejaría que el permiso de
     * desactivar cambie también roles y contraseña, y obligaría a pedir
     * `usuarios/modificar` donde alcanza `usuarios/desactivar`. Se mantiene el endpoint
     * propio (decisión registrada en el PR).
     *
     * `@UsuarioActual()` está por el criterio 4: sin saber quién pide, la API dejaba que
     * un administrador se desactivara a sí mismo y se quedara afuera del sistema.
     */
    @RequierePermiso('usuarios/desactivar')
    @ApiOperation({ summary: 'Activar o desactivar un usuario', description: 'Rechaza desactivarse a sí mismo.' })
    @Patch(':id/estado')
    cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoUsuarioDto, @UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.usuariosService.cambiarEstado(id, datos.activo, actual.usuarioId);
    }

    /**
     * Restablecimiento administrativo de la contraseña (issue #29, SEG-04).
     *
     * Pide el mismo permiso que el PATCH general, así que el criterio 4 lo impone la
     * API y no sólo el front: sin `usuarios/modificar` el guard responde 403 y lo
     * audita solo (#25).
     *
     * La respuesta trae la contraseña temporal en claro. Es la única vez que se
     * muestra: no se guarda en ningún lado y no hay endpoint para volver a leerla.
     */
    @RequierePermiso('usuarios/modificar')
    @ApiOperation({ summary: 'Restablecer la contraseña de otro usuario', description: 'La contraseña y su registro en la bitácora se escriben en una sola transacción: si la auditoría falla, la contraseña no cambia.' })
    @Post(':id/contrasenia')
    @HttpCode(HttpStatus.OK)
    restablecerContrasenia(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.usuariosService.restablecerContrasenia(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /** `@UsuarioActual()` por el criterio 4 de la #33, igual que el cambio de estado. */
    @RequierePermiso('usuarios/desactivar')
    @ApiOperation({ summary: 'Eliminar un usuario', description: 'Rechaza el borrado si el usuario tiene información asociada y ofrece desactivarlo.' })
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.usuariosService.eliminar(id, actual.usuarioId);
    }
}
