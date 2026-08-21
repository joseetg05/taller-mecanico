import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { EmpleadosService } from './empleados.service';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

/**
 * Sólo consulta: alta y edición de empleados son de la Fase de personal. Acá existe
 * para alimentar el desplegable de empleados en la pantalla de usuarios (issue #147).
 */
@ApiTags('Empleados')
@ApiErroresDeSesion()
@Controller('empleados')
export class EmpleadosController {
    constructor(private readonly empleadosService: EmpleadosService) {}

    @RequierePermiso('usuarios/consultar')
    @ApiOperation({ summary: 'Listar empleados', description: 'Sirve para asignar el mecánico de una cita o de un diagnóstico. Ojo: la columna de estado de esta tabla es EstadoLaboral y no Estado.' })
    @Get()
    listar() {
        return this.empleadosService.listar();
    }

    @RequierePermiso('usuarios/consultar')
    @ApiOperation({ summary: 'Obtener un empleado' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.empleadosService.obtener(id);
    }
}
