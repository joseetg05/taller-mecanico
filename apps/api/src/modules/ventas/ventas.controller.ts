import { Body, Controller, Get, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { VentasService } from './ventas.service';
import { AgregarLineaVentaDto, CrearVentaDto } from './dto/venta.dto';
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

    @RequierePermiso('ventas/consultar')
    @Get()
    listar() {
        return this.ventasService.listar();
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
