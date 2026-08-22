import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { VentasService } from './ventas.service';
import { AgregarLineaVentaDto, CrearVentaDto } from './dto/venta.dto';
import { RegistrarDevolucionDto } from './dto/devolucion.dto';
import { AnularVentaDto } from './dto/anular-venta.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Ventas (#101, y base del #102 al #105).
 *
 * **Las cuatro claves del módulo ya existían y están asignadas** —`ventas/consultar`,
 * `ventas/registrar`, `ventas/anular` y `ventas/aplicar-descuento`—: este tiquete **no crea ninguna**.
 *
 * `ventas/aplicar-descuento` se usa de verdad acá (§2.d): estaba sembrada y sin consumir.
 */
@Controller('ventas')
export class VentasController {
    constructor(private readonly ventasService: VentasService) {}

    /** **Antes de `:id`**: si no, `estados` se toma como un id y da 400. */
    @RequierePermiso('ventas/consultar')
    @Get('estados')
    listarEstados() {
        return this.ventasService.listarEstados();
    }

    /**
     * El límite de descuento, el impuesto por omisión y el id del cliente genérico.
     *
     * La pantalla los necesita para avisar **antes** de mandar y para preseleccionar el cliente de
     * contado sin adivinar su id (§11.5). **Quien decide sigue siendo el procedimiento.**
     */
    @RequierePermiso('ventas/consultar')
    @Get('configuracion')
    obtenerConfiguracion() {
        return this.ventasService.obtenerConfiguracion();
    }

    /**
     * La lista con los filtros del criterio 2 del #105.
     *
     * `desde` y `hasta` son **días del taller**: el procedimiento traduce el borde a UTC.
     */
    @RequierePermiso('ventas/consultar')
    @Get()
    listar(
        @Query('clienteId') clienteId?: string,
        @Query('vendedorId') vendedorId?: string,
        @Query('estadoVentaId') estadoVentaId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        return this.ventasService.listar({
            clienteId: clienteId ? Number(clienteId) : undefined,
            vendedorId: vendedorId ? Number(vendedorId) : undefined,
            estadoVentaId: estadoVentaId ? Number(estadoVentaId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    @RequierePermiso('ventas/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.ventasService.obtener(id);
    }

    @RequierePermiso('ventas/registrar')
    @Post()
    @ApiOperation({
        summary: 'Registra la venta, descuenta el inventario y genera el consecutivo, todo en una transacción.',
        description:
            'Sin `clienteId` la venta queda a nombre del **cliente genérico de contado**: `Ventas.ClienteID` es `NOT NULL`. Sin existencia responde `La existencia disponible es insuficiente.` salvo que el usuario tenga `inventario/autorizar-negativo` (y entonces el motivo es obligatorio). Un descuento por encima de `ConfiguracionesGenerales.LimiteDescuentos` requiere `ventas/aplicar-descuento`.'
    })
    crear(@Body() datos: CrearVentaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ventasService.crear(datos, actual, direccionIpDe(peticion));
    }

    /**
     * Anula la venta (#104).
     *
     * **Clave propia `ventas/anular`**, que ya existía y está asignada a Administrador y Supervisor
     * —verificado, no supuesto: una clave sin fila en `PermisosXRoles` da 403 hasta al administrador—.
     */
    @RequierePermiso('ventas/anular')
    @Patch(':id/anular')
    @ApiOperation({
        summary: 'Anula la venta, repone el inventario con movimientos contrarios y registra el motivo.',
        description:
            'El movimiento original **no se borra**. **Rechaza** si la venta tiene devoluciones registradas —la mercadería ya volvió— o si su factura está pagada. El motivo es obligatorio y **queda sólo en la bitácora**: `Ventas` no tiene columna para él.'
    })
    anular(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AnularVentaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ventasService.anular(id, datos.motivo, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * El motivo de la anulación (#104 §2.b).
     *
     * Sale de la **bitácora**, que es la única fuente. Lo consume el criterio 4 del #105.
     */
    @RequierePermiso('ventas/consultar')
    @Get(':id/motivo-anulacion')
    obtenerMotivoAnulacion(@Param('id', ParseIntPipe) id: number) {
        return this.ventasService.obtenerMotivoAnulacion(id);
    }

    /**
     * Registra la devolución de una línea de la venta (#103).
     *
     * **Se devuelve la línea completa**: `DevolucionesVentas` no tiene columna de cantidad. Usa
     * `ventas/registrar` — ningún criterio pide una clave propia y devolver es parte de operar la venta.
     */
    @RequierePermiso('ventas/registrar')
    @Post(':id/devoluciones')
    @ApiOperation({
        summary: 'Devuelve una línea de la venta, aumenta la existencia y recalcula el saldo de la factura.',
        description:
            '**La devolución es de la línea completa**: la tabla no tiene columna de cantidad. Aumenta el inventario con `Devolución de cliente` delegando en el escritor único, y baja `Facturas.SaldoPendiente` **con piso en cero, sin tocar `Total`**. Con la factura ya pagada rechaza y remite a la anulación de factura.'
    })
    registrarDevolucion(
        @Param('id', ParseIntPipe) _id: number,
        @Body() datos: RegistrarDevolucionDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ventasService.registrarDevolucion(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /** Las devoluciones ya registradas, para no ofrecer dos veces la misma línea. */
    @RequierePermiso('ventas/consultar')
    @Get(':id/devoluciones')
    listarDevoluciones(@Param('id', ParseIntPipe) id: number) {
        return this.ventasService.listarDevoluciones(id);
    }

    /**
     * El comprobante ya generado de la venta (#102, criterio 3).
     *
     * Es lo que la pantalla llama para **ofrecer abrirlo** cuando el `POST` responde 409. Devuelve
     * `null` si la venta todavía no tiene comprobante.
     */
    @RequierePermiso('facturas/consultar')
    @Get(':id/comprobante')
    obtenerComprobante(@Param('id', ParseIntPipe) id: number) {
        return this.ventasService.obtenerComprobante(id);
    }

    /**
     * Genera el comprobante de la venta (#102).
     *
     * **Clave `facturas/registrar`**, creada y asignada en `sql/procedimientos/facturacion.sql`: emitir
     * una factura no es lo mismo que registrar una venta, aunque hoy los dos permisos vayan juntos a
     * los mismos roles.
     *
     * El **PDF es el #109**: acá no hay ninguna librería de PDF. Este endpoint deja la factura creada
     * y la devuelve para que la pantalla la abra.
     */
    @RequierePermiso('facturas/registrar')
    @Post(':id/comprobante')
    @ApiOperation({
        summary: 'Crea la factura de una venta confirmada, con su consecutivo y los precios de la venta.',
        description:
            '**No inserta en `Facturas` por su cuenta**: delega en `sp_Facturas_Insertar`, el escritor único que comparte con el #106. Si la venta ya tiene comprobante responde **409 con el id y el código** de la factura existente, para que la pantalla pueda ofrecer abrirla.'
    })
    generarComprobante(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ventasService.generarComprobante(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /** Criterio 6. Descuenta inventario igual que el alta; se rechaza sobre una venta anulada. */
    @RequierePermiso('ventas/registrar')
    @Post(':id/lineas')
    agregarLinea(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarLineaVentaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ventasService.agregarLinea(id, datos, actual, direccionIpDe(peticion));
    }
}
