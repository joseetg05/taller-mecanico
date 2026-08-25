import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ActualizarUnidadMedidaDto } from './dto/actualizar-unidades-medida.dto';
import { CambiarEstadoUnidadMedidaDto } from './dto/cambiar-estado-unidades-medida.dto';
import { CrearUnidadMedidaDto } from './dto/crear-unidades-medida.dto';
import { UnidadesMedidaService } from './unidades-medida.service';

@ApiTags('Unidades de medida')
@ApiErroresDeSesion()
@Controller('unidades-medida')
export class UnidadesMedidaController {
	constructor(private readonly unidadesMedidaService: UnidadesMedidaService) {}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Listar unidades de medida' })
	@Get()
	listar() {
		return this.unidadesMedidaService.listar();
	}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Obtener una unidad de medida' })
	@Get(':id')
	obtener(@Param('id', ParseIntPipe) id: number) {
		return this.unidadesMedidaService.obtener(id);
	}

	@RequierePermiso('productos/registrar')
	@ApiOperation({ summary: 'Registrar una unidad de medida' })
	@Post()
	crear(@Body() datos: CrearUnidadMedidaDto) {
		return this.unidadesMedidaService.crear(datos);
	}

	@RequierePermiso('productos/modificar')
	@ApiOperation({ summary: 'Modificar una unidad de medida' })
	@Patch(':id')
	actualizar(@Param('id', ParseIntPipe) id: number, @Body() datos: ActualizarUnidadMedidaDto) {
		return this.unidadesMedidaService.actualizar(id, datos);
	}

	@RequierePermiso('productos/desactivar')
	@ApiOperation({ summary: 'Activar o desactivar una unidad de medida' })
	@Patch(':id/estado')
	cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoUnidadMedidaDto) {
		return this.unidadesMedidaService.cambiarEstado(id, datos.estado);
	}

	@RequierePermiso('productos/desactivar')
	@ApiOperation({ summary: 'Eliminar una unidad de medida' })
	@Delete(':id')
	@HttpCode(HttpStatus.NO_CONTENT)
	eliminar(@Param('id', ParseIntPipe) id: number) {
		return this.unidadesMedidaService.eliminar(id);
	}
}