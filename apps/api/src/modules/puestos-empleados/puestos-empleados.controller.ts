import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ActualizarPuestoEmpleadoDto } from './dto/actualizar-puesto-empleado.dto';
import { CambiarEstadoPuestoEmpleadoDto } from './dto/cambiar-estado-puesto-empleado.dto';
import { CrearPuestoEmpleadoDto } from './dto/crear-puesto-empleado.dto';
import { PuestosEmpleadosService } from './puestos-empleados.service';

@ApiTags('Puestos de empleados')
@ApiErroresDeSesion()
@Controller('puestos-empleados')
export class PuestosEmpleadosController {
	constructor(private readonly puestosEmpleadosService: PuestosEmpleadosService) {}

	@RequierePermiso('empleados/consultar')
	@ApiOperation({ summary: 'Listar puestos de empleados' })
	@Get()
	listar() {
		return this.puestosEmpleadosService.listar();
	}

	@RequierePermiso('empleados/consultar')
	@ApiOperation({ summary: 'Obtener un puesto de empleado' })
	@Get(':id')
	obtener(@Param('id', ParseIntPipe) id: number) {
		return this.puestosEmpleadosService.obtener(id);
	}

	@RequierePermiso('empleados/registrar')
	@ApiOperation({ summary: 'Registrar un puesto de empleado' })
	@Post()
	crear(@Body() datos: CrearPuestoEmpleadoDto) {
		return this.puestosEmpleadosService.crear(datos);
	}

	@RequierePermiso('empleados/modificar')
	@ApiOperation({ summary: 'Modificar un puesto de empleado' })
	@Patch(':id')
	actualizar(@Param('id', ParseIntPipe) id: number, @Body() datos: ActualizarPuestoEmpleadoDto) {
		return this.puestosEmpleadosService.actualizar(id, datos);
	}

	@RequierePermiso('empleados/desactivar')
	@ApiOperation({ summary: 'Activar o desactivar un puesto de empleado' })
	@Patch(':id/estado')
	cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoPuestoEmpleadoDto) {
		return this.puestosEmpleadosService.cambiarEstado(id, datos.estado);
	}

	@RequierePermiso('empleados/desactivar')
	@ApiOperation({ summary: 'Eliminar un puesto de empleado' })
	@Delete(':id')
	@HttpCode(HttpStatus.NO_CONTENT)
	eliminar(@Param('id', ParseIntPipe) id: number) {
		return this.puestosEmpleadosService.eliminar(id);
	}
}
