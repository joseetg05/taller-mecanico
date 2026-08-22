import { Body, Controller, Get, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { GarantiasService } from './garantias.service';
import { CrearGarantiaDto } from './dto/garantia.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Garantías (#114, y base del #115 al #117).
 *
 * Las tres claves —`garantias/consultar`, `garantias/registrar`, `garantias/resolver`— **las crea este
 * tiquete**: el catálogo no tenía ninguna del módulo.
 */
@Controller('garantias')
export class GarantiasController {
    constructor(private readonly garantiasService: GarantiasService) {}

    /** **Antes de `:id`**: si no, `catalogos` se toma como un id y da 400. */
    @RequierePermiso('garantias/consultar')
    @Get('catalogos')
    listarCatalogos() {
        return this.garantiasService.listarCatalogos();
    }

    @RequierePermiso('garantias/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.garantiasService.obtener(id);
    }

    @RequierePermiso('garantias/registrar')
    @Post()
    @ApiOperation({
        summary: 'Registra una garantía con sus tipos de cobertura',
        description:
            'Sin fecha de vencimiento se calcula con el plazo configurado. Exige orden de trabajo o venta: Garantias no tiene ClienteID y el cliente sale por ahí.'
    })
    crear(@Body() datos: CrearGarantiaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.garantiasService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
