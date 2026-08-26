import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { MarcasProductosService } from './marcas-productos.service';

@ApiTags('Marcas de productos')
@ApiErroresDeSesion()
@Controller('marcas-productos')
export class MarcasProductosController {
	constructor(private readonly marcasProductosService: MarcasProductosService) {}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Listar marcas de productos' })
	@Get()
	listar() {
		return this.marcasProductosService.listar();
	}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Obtener una marca de producto' })
	@Get(':id')
	obtener(@Param('id', ParseIntPipe) id: number) {
		return this.marcasProductosService.obtener(id);
	}
}
