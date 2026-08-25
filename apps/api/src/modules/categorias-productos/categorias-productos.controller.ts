import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ActualizarCategoriaProductoDto } from './dto/actualizar-categorias-productos.dto';
import { CambiarEstadoCategoriaProductoDto } from './dto/cambiar-estado-categorias-productos.dto';
import { CrearCategoriaProductoDto } from './dto/crear-categorias-productos.dto';
import { CategoriasProductosService } from './categorias-productos.service';

@ApiTags('Categorías de productos')
@ApiErroresDeSesion()
@Controller('categorias-productos')
export class CategoriasProductosController {
	constructor(private readonly categoriasProductosService: CategoriasProductosService) {}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Listar categorías de productos' })
	@Get()
	listar() {
		return this.categoriasProductosService.listar();
	}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Obtener una categoría de producto' })
	@Get(':id')
	obtener(@Param('id', ParseIntPipe) id: number) {
		return this.categoriasProductosService.obtener(id);
	}

	@RequierePermiso('productos/registrar')
	@ApiOperation({ summary: 'Registrar una categoría de producto' })
	@Post()
	crear(@Body() datos: CrearCategoriaProductoDto) {
		return this.categoriasProductosService.crear(datos);
	}

	@RequierePermiso('productos/modificar')
	@ApiOperation({ summary: 'Modificar una categoría de producto' })
	@Patch(':id')
	actualizar(@Param('id', ParseIntPipe) id: number, @Body() datos: ActualizarCategoriaProductoDto) {
		return this.categoriasProductosService.actualizar(id, datos);
	}

	@RequierePermiso('productos/desactivar')
	@ApiOperation({ summary: 'Activar o desactivar una categoría de producto' })
	@Patch(':id/estado')
	cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoCategoriaProductoDto) {
		return this.categoriasProductosService.cambiarEstado(id, datos.estado);
	}

	@RequierePermiso('productos/desactivar')
	@ApiOperation({ summary: 'Eliminar una categoría de producto' })
	@Delete(':id')
	@HttpCode(HttpStatus.NO_CONTENT)
	eliminar(@Param('id', ParseIntPipe) id: number) {
		return this.categoriasProductosService.eliminar(id);
	}
}