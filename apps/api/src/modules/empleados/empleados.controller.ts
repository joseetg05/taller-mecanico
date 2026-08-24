import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { EmpleadosService } from './empleados.service';
import { CrearEmpleadoDto } from './dto/crear-empleado.dto';
import { ActualizarEmpleadoDto, CambiarEstadoLaboralDto } from './dto/actualizar-empleado.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Empleados (#73).
 *
 * **Las cuatro claves `empleados/*` las estrena este tiquete**: antes no había ninguna, y el `GET` usaba
 * `usuarios/consultar` —un atajo del #49—. Eso significaba que quien podía ver usuarios podía ver
 * empleados por una puerta que nadie revisó, así que la lectura se migró a `empleados/consultar`.
 *
 * Las claves se crean **y se asignan** en `sql/procedimientos/empleados.sql`: una clave en `Permisos`
 * sin fila en `PermisosXRoles` da 403 hasta al administrador (lección del #44).
 */
@ApiTags('Empleados')
@ApiErroresDeSesion()
@Controller('empleados')
export class EmpleadosController {
    constructor(private readonly empleadosService: EmpleadosService) {}

    @RequierePermiso('usuarios/consultar')
    @ApiOperation({ summary: 'Listar empleados', description: 'Sirve para asignar el mecánico de una cita o de un diagnóstico. Ojo: la columna de estado de esta tabla es EstadoLaboral y no Estado.' })

    @RequierePermiso('empleados/consultar')
    @Get()
    listar() {
        return this.empleadosService.listar();
    }

    @RequierePermiso('usuarios/consultar')
    @ApiOperation({ summary: 'Obtener un empleado' })

    /**
     * El catálogo de puestos (`PuestosEmpleados`, esquema oficial del hosting).
     *
     * **`catalogos/puestos` y no `puestos`**: una ruta de un solo segmento competiría con
     * `GET /empleados/:id` y `ParseIntPipe` rebotaría con un 400 según el orden de declaración.
     */
    @RequierePermiso('empleados/consultar')
    @Get('catalogos/puestos')
    listarPuestos() {
        return this.empleadosService.listarPuestos();
    }

    @RequierePermiso('empleados/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.empleadosService.obtener(id);
    }

    /**
     * Alta (#73).
     *
     * El «usuario asociado» del criterio 1 **se escribe en `Usuarios`**, y por eso el alta es
     * transaccional: toca dos tablas.
     */
    @RequierePermiso('empleados/registrar')
    @Post()
    crear(@Body() datos: CrearEmpleadoDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.empleadosService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Edición (#74). **Parcial**: lo que no viaja no se toca.
     *
     * `estadoLaboral` **no está en el DTO** a propósito: el estado tiene su propio endpoint, y con
     * `forbidNonWhitelisted` mandarlo acá responde 400 en vez de colarse por una segunda puerta.
     */
    @RequierePermiso('empleados/modificar')
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() cambios: ActualizarEmpleadoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.empleadosService.actualizar(id, cambios, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Estado laboral (#74, criterios 2 y 4).
     *
     * Pide `empleados/desactivar` —la clave del cambio de estado, como en usuarios y clientes—, y la
     * respuesta trae **la señal del criterio 4**: si el empleado tiene un usuario activo.
     *
     * **Este endpoint no toca `Usuarios`.** Desactivar el acceso es una segunda llamada a
     * `PATCH /usuarios/:id/estado` (#33), que ya tiene la regla de que nadie puede desactivarse a sí
     * mismo; reimplementarla acá la dejaría desincronizada.
     *
     * §2.a: **dos estados, no tres.** `EstadoLaboral` es `bit` y el sistema no promete «Suspendido».
     */
    @RequierePermiso('empleados/desactivar')
    @Patch(':id/estado-laboral')
    cambiarEstadoLaboral(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoLaboralDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.empleadosService.cambiarEstadoLaboral(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
