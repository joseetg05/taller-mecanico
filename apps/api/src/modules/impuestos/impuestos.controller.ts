import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ImpuestosService } from './impuestos.service';

/**
 * Catálogo compartido: tanto el formulario de productos como el de
 * servicios necesitan elegir un impuesto (IVA, Exento, etc.). No hay
 * un permiso genérico ya establecido para catálogos compartidos, así
 * que se reutiliza 'productos/consultar' —el permiso amplio de
 * lectura de catálogos— también desde la pantalla de servicios.
 */
@ApiTags('Impuestos')
@ApiErroresDeSesion()
@Controller('impuestos')
export class ImpuestosController {
	constructor(private readonly impuestosService: ImpuestosService) {}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Listar impuestos' })
	@Get()
	listar() {
		return this.impuestosService.listar();
	}

	@RequierePermiso('productos/consultar')
	@ApiOperation({ summary: 'Obtener un impuesto' })
	@Get(':id')
	obtener(@Param('id', ParseIntPipe) id: number) {
		return this.impuestosService.obtener(id);
	}
}
