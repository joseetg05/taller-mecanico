import { Body, Controller, Get, Param, ParseIntPipe, Post, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { FacturasService } from './facturas.service';
import { AgregarProductoFacturaDto, AgregarServicioFacturaDto, CrearFacturaDto } from './dto/factura.dto';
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

    @RequierePermiso('facturas/consultar')
    @Get()
    listar() {
        return this.facturasService.listar();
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
            'Los cuatro orígenes del criterio 1 se expresan con `ordenTrabajoId` y `ventaId`, las dos nullable. Nace en **`Pendiente de pago`** y **sin forma de pago**: `Facturas` no la tiene y la registra el #111. Un descuento sobre `ConfiguracionesGenerales.LimiteDescuentos` exige `ventas/aplicar-descuento`.'
    })
    crear(@Body() datos: CrearFacturaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.facturasService.crear(datos, actual, direccionIpDe(peticion));
    }

    /** Criterio 6. Sólo sobre una factura **pendiente de pago**. */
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
