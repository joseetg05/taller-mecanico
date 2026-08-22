import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { GarantiasService } from './garantias.service';
import { CrearGarantiaDto } from './dto/garantia.dto';
import { CrearReclamoDto } from './dto/reclamo.dto';
import { ResolverReclamoDto } from './dto/resolver.dto';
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
    @Get('reclamos/estados')
    listarEstadosDeReclamo() {
        return this.garantiasService.listarEstadosDeReclamo();
    }

    @RequierePermiso('garantias/consultar')
    @Get(':id/reclamos')
    listarReclamos(@Param('id', ParseIntPipe) id: number) {
        return this.garantiasService.listarReclamos(id);
    }

    /**
     * #116 — registra un reclamo. Nace **pendiente**.
     *
     * Con la garantía vencida y sin `confirmadoVencida`, responde **409 con el literal del criterio 2**:
     * la advertencia vive en el servidor, no sólo en la pantalla.
     */
    @RequierePermiso('garantias/registrar')
    @Post('reclamos')
    @ApiOperation({
        summary: 'Registra un reclamo de garantía',
        description: 'Notifica a los usuarios con garantias/resolver. La notificación es best-effort: su fallo no revierte el reclamo.'
    })
    crearReclamo(@Body() datos: CrearReclamoDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.garantiasService.crearReclamo(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /** El contexto de la orden de garantía: si se puede generar y con qué (#117, criterio 2). */
    @RequierePermiso('garantias/resolver')
    @Get('reclamos/:id/contexto-orden')
    obtenerContextoDeOrden(@Param('id', ParseIntPipe) id: number) {
        return this.garantiasService.obtenerContextoDeOrden(id);
    }

    /**
     * #117 — resuelve el reclamo. **Clave propia: `garantias/resolver`.**
     *
     * Sin la clave, 403 (criterio 3). Ocultar el botón no es autorizar.
     */
    @RequierePermiso('garantias/resolver')
    @Patch('reclamos/:id/resolver')
    @ApiOperation({
        summary: 'Resuelve un reclamo de garantía',
        description:
            'El resultado es el estado (Procede / No procede). Quién resolvió queda en la bitácora, de forma transaccional: ReclamosGarantias no tiene UsuarioResuelveID.'
    })
    resolverReclamo(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ResolverReclamoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.garantiasService.resolverReclamo(id, datos, actual.usuarioId, direccionIpDe(peticion));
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
