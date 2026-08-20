import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ClientesService } from './clientes.service';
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
}
