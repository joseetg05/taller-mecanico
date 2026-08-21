import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ClientesService } from './clientes.service';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CambiarEstadoClienteDto } from './dto/cambiar-estado-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('clientes')
export class ClientesController {
    constructor(private readonly clientesService: ClientesService) {}

    @RequierePermiso('clientes/consultar')
    @Get()
    listar() {
        return this.clientesService.listar();
    }

    @RequierePermiso('clientes/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.obtener(id);
    }

    @RequierePermiso('clientes/registrar')
    @Post()
    crear(@Body() datos: CrearClienteDto) {
        return this.clientesService.crear(datos);
    }

    /**
     * Los datos del cliente. **No** el estado: `activo` no es parte del DTO y mandarlo
     * responde 400. Ver `ActualizarClienteDto` y el endpoint de abajo.
     */
    @RequierePermiso('clientes/modificar')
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
    @Patch(':id/estado')
    cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoClienteDto) {
        return this.clientesService.cambiarEstado(id, datos.activo);
    }

    @RequierePermiso('clientes/desactivar')
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.clientesService.eliminar(id);
    }
}
