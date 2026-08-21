import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { RolesService } from './roles.service';
import { ActualizarRolDto } from './dto/actualizar-rol.dto';
import { CambiarEstadoRolDto } from './dto/cambiar-estado-rol.dto';
import { CrearRolDto } from './dto/crear-rol.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

@ApiTags('Roles')
@ApiErroresDeSesion()
@Controller('roles')
export class RolesController {
    constructor(private readonly rolesService: RolesService) {}

    @RequierePermiso('roles/consultar')
    @ApiOperation({ summary: 'Listar roles', description: 'Cada rol viene con sus claves de permiso y con cuántos usuarios lo tienen.' })
    @Get()
    listar() {
        return this.rolesService.listar();
    }

    @RequierePermiso('roles/consultar')
    @ApiOperation({ summary: 'Obtener un rol' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.rolesService.obtener(id);
    }

    @RequierePermiso('roles/registrar')
    @ApiOperation({ summary: 'Registrar un rol', description: 'Un rol sin permisos se rechaza: no serviría para nada.' })
    @Post()
    crear(@Body() datos: CrearRolDto) {
        return this.rolesService.crear(datos);
    }

    /**
     * Los datos del rol. **No** el estado: desde la #36 `activo` no es parte del DTO y
     * mandarlo responde 400. Ver `ActualizarRolDto` y el endpoint de abajo.
     */
    @RequierePermiso('roles/modificar')
    @ApiOperation({ summary: 'Modificar un rol', description: 'La lista de permisos se reemplaza completa.' })
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarRolDto) {
        return this.rolesService.actualizar(id, cambios);
    }

    /**
     * Baja lógica del rol (criterio 6 de la #36). Endpoint aparte del PATCH general
     * porque va por `sp_Roles_CambiarEstado`, que sólo puede tocar `Estado`: activar o
     * desactivar no puede cambiarle de paso el nombre ni los permisos al rol.
     *
     * Pide `roles/desactivar`, que hasta la #36 sólo protegía el `DELETE`: es la misma
     * capacidad —dejar un rol sin efecto— en su versión reversible.
     *
     * `@UsuarioActual()` está por el criterio 5: sin saber quién pide, la API dejaba que
     * un administrador desactivara su propio rol y perdiera el acceso en la petición
     * siguiente.
     */
    @RequierePermiso('roles/desactivar')
    @ApiOperation({ summary: 'Activar o desactivar un rol', description: 'Rechaza desactivar un rol propio del usuario que opera.' })
    @Patch(':id/estado')
    cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoRolDto, @UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.rolesService.cambiarEstado(id, datos.activo, actual.usuarioId);
    }

    @RequierePermiso('roles/desactivar')
    @ApiOperation({ summary: 'Eliminar un rol', description: 'Rechaza el borrado si hay usuarios con ese rol y ofrece desactivarlo.' })
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.rolesService.eliminar(id);
    }
}
