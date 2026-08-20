import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { VehiculosService } from './vehiculos.service';
import { CrearVehiculoDto } from './dto/crear-vehiculo.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';

@Controller('vehiculos')
export class VehiculosController {
    constructor(private readonly vehiculosService: VehiculosService) {}

    /**
     * `?clienteId=` es opcional: sin él trae todos, con él los de un cliente. Es lo que el
     * #47 —historial del vehículo— y la pantalla del cliente van a necesitar, y sale del
     * mismo procedimiento en vez de un endpoint aparte.
     */
    @RequierePermiso('vehiculos/consultar')
    @Get()
    listar(@Query('clienteId') clienteId?: string) {
        return this.vehiculosService.listar(clienteId ? Number(clienteId) : undefined);
    }

    /**
     * Los cinco desplegables del diálogo. Pide `vehiculos/consultar` y no `registrar`:
     * también los necesita la edición, y quien puede ver la grilla puede ver los catálogos
     * que ella misma muestra como texto.
     *
     * Va **antes** de `:id` a propósito: aunque `'catalogos'` no es un entero y
     * `ParseIntPipe` lo rechazaría, dejar el orden explícito evita que el próximo endpoint
     * con nombre se coma un 400 raro.
     */
    @RequierePermiso('vehiculos/consultar')
    @Get('catalogos')
    listarCatalogos(@Query('vehiculoId') vehiculoId?: string) {
        return this.vehiculosService.listarCatalogos(vehiculoId ? Number(vehiculoId) : undefined);
    }

    @RequierePermiso('vehiculos/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.vehiculosService.obtener(id);
    }

    @RequierePermiso('vehiculos/registrar')
    @Post()
    crear(@Body() datos: CrearVehiculoDto) {
        return this.vehiculosService.crear(datos);
    }
}
