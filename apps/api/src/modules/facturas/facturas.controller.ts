import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { FacturasService } from './facturas.service';
import { AgregarProductoFacturaDto, AgregarServicioFacturaDto, CrearFacturaDto } from './dto/factura.dto';
import { AnularFacturaDto } from './dto/anular-factura.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Facturación (#106, y base del #107 al #110).
 *
 * `facturas/registrar` **la creó el #102**, que necesitó emitir facturas antes que este módulo
 * existiera. Acá no se crea ninguna clave.
 */
@Controller('facturas')
export class FacturasController {
    constructor(private readonly facturasService: FacturasService) {}

    /** **Antes de `:id`**: si no, `estados` se toma como un id y da 400. */
    @RequierePermiso('facturas/consultar')
    @Get('estados')
    listarEstados() {
        return this.facturasService.listarEstados();
    }

    /**
     * Los datos del taller del criterio 2 y el límite de descuento del criterio 3.
     *
     * Salen de `ConfiguracionesGenerales`, **no de una constante del front** (§11.5).
     */
    @RequierePermiso('facturas/consultar')
    @Get('datos-taller')
    obtenerDatosDelTaller() {
        return this.facturasService.obtenerDatosDelTaller();
    }

    /** La lista con los filtros del criterio 2 del #110. `desde`/`hasta` son **días del taller**. */
    @RequierePermiso('facturas/consultar')
    @Get()
    listar(
        @Query('clienteId') clienteId?: string,
        @Query('estadoFacturaId') estadoFacturaId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('soloConSaldo') soloConSaldo?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        return this.facturasService.listar({
            clienteId: clienteId ? Number(clienteId) : undefined,
            estadoFacturaId: estadoFacturaId ? Number(estadoFacturaId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            soloConSaldo: soloConSaldo === 'true',
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    @RequierePermiso('facturas/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.facturasService.obtener(id);
    }

    @RequierePermiso('facturas/registrar')
    @Post()
    @ApiOperation({
        summary: 'Emite una factura desde una orden, una venta, servicios independientes o una combinación.',
        description:
            'Los cuatro orígenes del criterio 1 se expresan con `ordenTrabajoId` y `ventaId`, las dos nullable. Nace en **`Pendiente`** y **sin forma de pago**: `Facturas` no la tiene y la registra el #111. Un descuento sobre `ConfiguracionesGenerales.LimiteDescuentos` exige `ventas/aplicar-descuento`.'
    })
    crear(@Body() datos: CrearFacturaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.facturasService.crear(datos, actual, direccionIpDe(peticion));
    }

    /**
     * Recalcula el estado y el saldo (#107).
     *
     * **Es el único camino por el que se escribe el saldo.** El saldo se rearma desde los pagos, así
     * que llamarlo dos veces no cambia nada — probado.
     *
     * `estado` sólo se manda para forzar `Anulada` o `Reembolsada`, que **son decisiones**, no
     * consecuencias del saldo.
     */
    @RequierePermiso('facturas/registrar')
    @Patch(':id/estado')
    @ApiOperation({
        summary: 'Recalcula el saldo desde los pagos y deriva el estado.',
        description:
            'Sin pagos, `Pendiente`; con pagos parciales, `Parcialmente pagada`; cubierto el total, `Pagada`. Una factura **`Anulada` o `Reembolsada` no se mueve** aunque reciba pagos. El cambio queda en la bitácora con el valor anterior y el nuevo.'
    })
    actualizarEstadoYSaldo(
        @Param('id', ParseIntPipe) id: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
        @Query('estado') estado?: string
    ) {
        return this.facturasService.actualizarEstadoYSaldo(id, actual.usuarioId, direccionIpDe(peticion), estado);
    }

    /**
     * La factura lista para imprimir (#109).
     *
     * **Devuelve datos, no un PDF.** El documento se arma en el navegador y se imprime con el diálogo
     * del sistema; la decisión y su costo están en el PR del #109. Todo viene en **una sola consulta**
     * para que la cabecera y el detalle no puedan quedar de facturas distintas.
     */
    @RequierePermiso('facturas/consultar')
    @Get(':id/impresion')
    @ApiOperation({
        summary: 'La factura con los datos del taller y el detalle, en una sola consulta.',
        description: 'Incluye `estaAnulada` y el motivo, para que el documento impreso de una factura anulada no se confunda con uno válido.'
    })
    obtenerParaImpresion(@Param('id', ParseIntPipe) id: number) {
        return this.facturasService.obtenerParaImpresion(id);
    }

    /**
     * Anula la factura (#108).
     *
     * **Clave `facturas/anular`**, que ya existía y está asignada a Administrador y Supervisor
     * —verificado, no supuesto—. Sin ella la API rechaza con **403** (criterio 4).
     *
     * **No devuelve inventario ni anula pagos**: el #104 ya devuelve el inventario al anular la venta,
     * y hacerlo también acá duplicaría la existencia.
     */
    @RequierePermiso('facturas/anular')
    @Patch(':id/anular')
    @ApiOperation({
        summary: 'Anula la factura y registra el motivo en la bitácora.',
        description:
            'Una factura **pagada sí se puede anular** —lo que no se puede es borrarla—. **No toca inventario ni pagos**. El motivo es obligatorio y queda **sólo en la bitácora**: `Facturas` no tiene columna para él.'
    })
    anular(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AnularFacturaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.facturasService.anular(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /** El motivo de la anulación, desde la bitácora. Lo consume el #110. */
    @RequierePermiso('facturas/consultar')
    @Get(':id/motivo-anulacion')
    obtenerMotivoAnulacion(@Param('id', ParseIntPipe) id: number) {
        return this.facturasService.obtenerMotivoAnulacion(id);
    }

    /**
     * Criterio 4 del #107 — **las facturas no se eliminan.**
     *
     * El endpoint existe para responder con sentido en vez de un 404 de ruta: siempre rechaza, y con
     * una factura pagada lo dice con su propio literal.
     */
    @RequierePermiso('facturas/anular')
    @Delete(':id')
    @ApiOperation({ summary: 'Siempre rechaza: el proyecto anula facturas, no las borra.' })
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.facturasService.validarEliminable(id);
    }

    /** Criterio 6. Sólo sobre una factura **pendiente**. */
    @RequierePermiso('facturas/registrar')
    @Post(':id/productos')
    agregarProducto(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarProductoFacturaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.facturasService.agregarProducto(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('facturas/registrar')
    @Post(':id/servicios')
    agregarServicio(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarServicioFacturaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.facturasService.agregarServicio(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
