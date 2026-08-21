import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ClientesService } from './clientes.service';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CambiarEstadoClienteDto } from './dto/cambiar-estado-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

@ApiTags('Clientes')
@ApiErroresDeSesion()
@Controller('clientes')
export class ClientesController {
    constructor(private readonly clientesService: ClientesService) {}

    @RequierePermiso('clientes/consultar')
    @ApiOperation({ summary: 'Listar clientes', description: 'No filtra por estado: un cliente desactivado sigue en la lista con su marca, porque desactivar no es borrar y su historial se conserva.' })
    @Get()
    listar() {
        return this.clientesService.listar();
    }

    @RequierePermiso('clientes/consultar')
    @ApiOperation({ summary: 'Obtener un cliente' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.obtener(id);
    }

    @RequierePermiso('clientes/registrar')
    @ApiOperation({ summary: 'Registrar un cliente', description: 'El tipo de cliente son los valores Fisico o Juridico, sin tilde: es el valor de la base, no la etiqueta de la pantalla.' })
    @Post()
    crear(@Body() datos: CrearClienteDto) {
        return this.clientesService.crear(datos);
    }

    /**
     * Los datos del cliente. **No** el estado: `activo` no es parte del DTO y mandarlo
     * responde 400. Ver `ActualizarClienteDto` y el endpoint de abajo.
     */
    @RequierePermiso('clientes/modificar')
    @ApiOperation({ summary: 'Modificar un cliente', description: 'Lo que no viaja no se toca. Una cadena vacía en teléfono, correo o dirección borra el dato; en los obligatorios responde 400.' })
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarClienteDto) {
        return this.clientesService.actualizar(id, cambios);
    }

    /**
     * Baja lógica (criterios 2 y 6 de la #41). Endpoint aparte del PATCH general porque va
     * por `sp_Clientes_CambiarEstado`, que sólo puede tocar `Estado`: activar o desactivar
     * no puede cambiarle de paso la identificación al cliente.
     *
     * Pide `clientes/desactivar`, el mismo permiso que el `DELETE`: es la misma capacidad
     * —dejar un cliente sin efecto— en su versión reversible.
     */
    @RequierePermiso('clientes/desactivar')
    @ApiOperation({ summary: 'Activar o desactivar un cliente', description: 'Desactivar no borra nada: el cliente deja de ofrecerse para operaciones nuevas y su historial sigue completo.' })
    @Patch(':id/estado')
    cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoClienteDto) {
        return this.clientesService.cambiarEstado(id, datos.activo);
    }

    /* --- Historial del cliente (#43) --- */

    /**
     * Las cuatro pestañas del criterio 1. Cada una exige **el permiso de su módulo**, no
     * `clientes/consultar`.
     *
     * El criterio 5 sólo nombra facturación, pero §2.d del documento lo dejaba planteado y
     * hay que resolverlo: si las otras pestañas no pidieran nada, un usuario con sólo
     * `clientes/consultar` vería todo el historial del cliente —sus órdenes, sus ventas—
     * sin tener permiso para ninguno de esos módulos. La regla que se eligió es la
     * conservadora y la que generaliza el criterio 5 en vez de tratarlo como excepción:
     *
     *   vehículos    → `vehiculos/consultar`
     *   reparaciones → `ordenes/consultar`
     *   compras      → `ventas/consultar`
     *   facturas     → `facturas/consultar`   ← el que pide el criterio 5
     *
     * Los cuatro ya estaban en el catálogo (#22), así que no hubo que inventar ninguno.
     *
     * **Y el permiso se exige acá, no sólo escondiendo la pestaña**: esconderla es UX, y un
     * `curl` la traería igual. Es la lección del criterio 4 del #33 (trampa 7).
     */
    @RequierePermiso('vehiculos/consultar')
    @ApiOperation({ summary: 'Vehículos del cliente', description: 'Exige además el permiso de consultar vehículos: por esta ventana se ven datos de otro módulo.' })
    @Get(':id/vehiculos')
    listarVehiculos(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.listarVehiculos(id);
    }

    @RequierePermiso('ordenes/consultar')
    @ApiOperation({ summary: 'Reparaciones del cliente', description: 'El total es la suma del detalle de la orden, no el de la factura, y se rotula Total del trabajo. Una orden sin detalle devuelve null, que no es lo mismo que cero.' })
    @Get(':id/reparaciones')
    listarReparaciones(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.listarReparaciones(id);
    }

    /**
     * «Compras» para el usuario, `Ventas` en la base: la tabla `Compras` es a proveedores y
     * no tiene `ClienteID`. Ver §2.b del documento del #43.
     */
    @RequierePermiso('ventas/consultar')
    @ApiOperation({ summary: 'Compras del cliente', description: 'Compras en la pantalla es la tabla Ventas en la base: la tabla Compras es a proveedores y no tiene cliente.' })
    @Get(':id/compras')
    listarCompras(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.listarCompras(id);
    }

    /** Criterio 4: las facturas con sus pagos, y el total adeudado del cliente. */
    @RequierePermiso('facturas/consultar')
    @ApiOperation({ summary: 'Facturas del cliente con sus pagos', description: 'Los pagos vienen anidados en su factura y el total adeudado lo calcula el servidor una sola vez.' })
    @Get(':id/facturas')
    listarFacturacion(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.listarFacturacion(id);
    }

    @RequierePermiso('clientes/desactivar')
    @ApiOperation({ summary: 'Eliminar un cliente', description: 'Cuenta las siete tablas que referencian al cliente y rechaza el borrado si hay algo asociado, diciendo cuánto hay.' })
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.eliminar(id);
    }
}
