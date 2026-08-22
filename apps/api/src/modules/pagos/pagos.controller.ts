import { Body, Controller, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { PagosService } from './pagos.service';
import { RegistrarPagoDto } from './dto/pago.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Pagos (#111).
 *
 * El cobro cuelga de la factura —`POST /facturas/:id/pagos`— porque un pago sin factura no existe.
 * `pagos/registrar` ya estaba sembrada (PermisoID 42) y asignada a Administrador y Cajero.
 */
@Controller()
export class PagosController {
    constructor(private readonly pagosService: PagosService) {}

    /**
     * #113 — el listado con su arqueo. Clave propia: `pagos/consultar`, creada por este tiquete.
     *
     * Sin la clave, 403 (criterio 4). Ocultar la opción del menú no es autorizar.
     */
    @RequierePermiso('pagos/consultar')
    @Get('pagos')
    @ApiOperation({
        summary: 'Lista los pagos con el arqueo por forma de pago',
        description: 'Filtros, orden y paginación en SQL. El resumen se calcula sobre el rango filtrado completo, no sobre la página.'
    })
    listar(
        @Query('formaPagoId') formaPagoId?: string,
        @Query('usuarioId') usuarioId?: string,
        @Query('clienteId') clienteId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        return this.pagosService.listar({
            formaPagoId: formaPagoId ? Number(formaPagoId) : undefined,
            usuarioId: usuarioId ? Number(usuarioId) : undefined,
            clienteId: clienteId ? Number(clienteId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    @RequierePermiso('pagos/consultar')
    @Get('pagos/cajeros')
    listarCajeros() {
        return this.pagosService.listarCajeros();
    }

    /** Los ids de forma de pago salen de acá, no de `apps/web/data/` (§11.5). */
    @RequierePermiso('pagos/consultar')
    @Get('pagos/formas')
    listarFormasDePago() {
        return this.pagosService.listarFormasDePago();
    }

    /**
     * #112 — el cuadre de la factura: facturado, pagado, saldo guardado y saldo calculado.
     *
     * Va con `facturas/consultar` y no con una clave de pagos: es parte del detalle de la factura.
     */
    @RequierePermiso('facturas/consultar')
    @Get('facturas/:id/saldo')
    @ApiOperation({
        summary: 'Devuelve el cuadre de la factura',
        description: 'Sólo lectura. Compara el saldo guardado con el calculado y avisa si difieren (criterio 5 del #112).'
    })
    obtenerCuadre(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.pagosService.obtenerCuadre(id, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('pagos/registrar')
    @Post('facturas/:id/pagos')
    @ApiOperation({
        summary: 'Registra un pago simple o combinado contra una factura',
        description:
            'El combinado son N filas de PagosFacturas en la misma transacción. El saldo y el estado los actualiza sp_Facturas_ActualizarEstadoYSaldo (#107), llamado desde el procedimiento.'
    })
    registrar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: RegistrarPagoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        /* Quién recibe el pago sale de la sesión, **nunca del cuerpo** (trampa 4 de la guía). */
        return this.pagosService.registrar(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
