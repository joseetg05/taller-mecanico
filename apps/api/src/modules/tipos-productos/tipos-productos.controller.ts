import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { TiposProductosService } from './tipos-productos.service';

@ApiTags('Tipos de productos')
@ApiErroresDeSesion()
@Controller('tipos-productos')
export class TiposProductosController {
	constructor(private readonly tiposProductosService: TiposProductosService) {}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Listar tipos de productos' })
	@Get()
	listar() {
		return this.tiposProductosService.listar();
	}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Obtener un tipo de producto' })
	@Get(':id')
	obtener(@Param('id', ParseIntPipe) id: number) {
		return this.tiposProductosService.obtener(id);
	}
}
