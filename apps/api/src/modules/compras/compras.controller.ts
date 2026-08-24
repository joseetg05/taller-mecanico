import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { ComprasService } from './compras.service';
import { AgregarLineaDto, CrearCompraDto } from './dto/compra.dto';
import { AnularCompraDto } from './dto/anular.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Compras (#97).
 *
 * `compras/consultar` y `compras/registrar` **ya existían** en el catálogo y están asignadas —medido—,
 * así que este tiquete **no crea ninguna clave**. `compras/anular` la crea el #99, que es su dueño.
 *
 * **No hay endpoint que mueva inventario**: eso es el #98.
 */
@Controller('compras')
export class ComprasController {
    constructor(private readonly comprasService: ComprasService) {}

    /** **Antes de `:id`**: si no, `estados` se toma como un id y da 400. */
    @RequierePermiso('compras/consultar')
    @Get('estados')
    listarEstados() {
        return this.comprasService.listarEstados();
    }

    /**
     * El catálogo de formas de pago, **compartido** con ventas (#101) y pagos (#111).
     *
     * Vive acá porque este tiquete lo estrena. Quien lo necesite después que lo reuse: dos grafías de
     * «Transferencia» dejarían los reportes de pagos partidos en dos.
     */
    @RequierePermiso('compras/consultar')
    @Get('formas-pago')
    listarFormasDePago() {
        return this.comprasService.listarFormasDePago();
    }

    /**
     * La lista con los filtros del criterio 2 del #100.
     *
     * `desde` y `hasta` son **días del taller**, no instantes: el procedimiento traduce el borde a UTC.
     */
    @RequierePermiso('compras/consultar')
    @Get()
    listar(
        @Query('proveedorId') proveedorId?: string,
        @Query('estadoCompraId') estadoCompraId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('soloConSaldo') soloConSaldo?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        return this.comprasService.listar({
            proveedorId: proveedorId ? Number(proveedorId) : undefined,
            estadoCompraId: estadoCompraId ? Number(estadoCompraId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            soloConSaldo: soloConSaldo === 'true',
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    @RequierePermiso('compras/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.comprasService.obtener(id);
    }

    /**
     * Registra la compra (#97).
     *
     * La compra nace **pendiente de confirmación** y **no mueve existencias** — el criterio 3 del #98
     * depende de que acá no se toque el inventario.
     */
    @RequierePermiso('compras/registrar')
    @Post()
    @ApiOperation({
        summary: 'Registra una compra con sus líneas y, según la modalidad, su primer pago.',
        description:
            'La forma de pago **no va en la cabecera**: `Compras` no tiene `FormaPagoID`. De contado se crea la compra y un pago por el total; a crédito, la compra sin pagos; parcial, la compra y un abono. La modalidad **no se guarda**: se deriva del saldo. **No mueve inventario** (eso es el #98).'
    })
    crear(@Body() datos: CrearCompraDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.comprasService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Confirma la compra y actualiza el inventario (#98).
     *
     * **Usa `compras/registrar`**: confirmar es parte de registrar la compra, y ningún criterio del #98
     * pide una clave propia. Crear una de más la dejaría sin asignar en la mitad de los roles (el
     * defecto del #44).
     *
     * `bodegaId` es opcional: sin él cada producto entra a su bodega por omisión. `DetallesCompras` no
     * tiene bodega por línea —está anotado como petición de esquema—.
     */
    @RequierePermiso('compras/registrar')
    @Patch(':id/confirmar')
    @ApiOperation({
        summary: 'Confirma la compra, suma las existencias y registra un movimiento `Compra` por producto.',
        description:
            'Todo en **una transacción**: si una línea falla, se revierte la compra entera con sus movimientos. Confirmar dos veces responde `La compra ya fue confirmada.`. Actualiza el costo de referencia del proveedor; **no toca `Productos.PrecioVenta`**.'
    })
    confirmar(
        @Param('id', ParseIntPipe) id: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
        @Query('bodegaId') bodegaId?: string
    ) {
        return this.comprasService.confirmar(id, actual.usuarioId, direccionIpDe(peticion), bodegaId ? Number(bodegaId) : undefined);
    }

    /**
     * Anula la compra (#99).
     *
     * **Clave propia, `compras/anular`** —creada y asignada en el `.sql`, sólo a Administrador y
     * Supervisor—: quien registra compras todos los días no es necesariamente quien puede deshacerlas.
     *
     * Si la compra estaba confirmada y la mercadería ya se consumió, hacen falta **dos** permisos:
     * éste y `inventario/autorizar-negativo` (#93). El mensaje lo dice en vez de devolver un 403 pelado.
     */
    @RequierePermiso('compras/anular')
    @Patch(':id/anular')
    @ApiOperation({
        summary: 'Anula la compra y, si estaba confirmada, revierte el inventario con un movimiento contrario.',
        description:
            'El movimiento original **no se borra**: se registra una `Devolución a proveedor` con el mismo código de compra. Una compra pendiente **no toca el inventario**. Si la existencia no alcanza, requiere `inventario/autorizar-negativo`. El motivo es obligatorio y queda en la bitácora.'
    })
    anular(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AnularCompraDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.comprasService.anular(id, datos.motivo, actual, direccionIpDe(peticion));
    }

    /** Criterio 6. Sólo sobre una compra **pendiente de confirmación**. */
    @RequierePermiso('compras/registrar')
    @Post(':id/lineas')
    agregarLinea(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarLineaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.comprasService.agregarLinea(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
