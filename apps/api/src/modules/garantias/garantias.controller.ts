import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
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

    /** #115 — el listado, con filtros y paginación en SQL. */
    @RequierePermiso('garantias/consultar')
    @Get()
    listar(
        @Query('estadoGarantiaId') estadoGarantiaId?: string,
        @Query('clienteId') clienteId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('soloPorVencer') soloPorVencer?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        return this.garantiasService.listar({
            estadoGarantiaId: estadoGarantiaId ? Number(estadoGarantiaId) : undefined,
            clienteId: clienteId ? Number(clienteId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            soloPorVencer: soloPorVencer === 'true',
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    /**
     * #115, criterio 3 — dispara los avisos de garantías por vencer.
     *
     * **No se llama al abrir la pantalla**: es un proceso que corre una vez al día o a pedido. Si se
     * generaran al listar, cada recarga duplicaría la campana (defecto documentado en el #91).
     */
    @RequierePermiso('garantias/registrar')
    @Post('notificar-por-vencer')
    @ApiOperation({
        summary: 'Genera las notificaciones de garantías próximas a vencer',
        description: 'Idempotente: no repite el aviso mientras la garantía siga en la misma ventana, leído o no.'
    })
    notificarProximasAVencer() {
        return this.garantiasService.notificarProximasAVencer();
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
