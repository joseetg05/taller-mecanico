import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { VehiculosService } from './vehiculos.service';
import { ActualizarVehiculoDto } from './dto/actualizar-vehiculo.dto';
import { CambiarEstadoVehiculoDto } from './dto/cambiar-estado-vehiculo.dto';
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

    /**
     * Los datos del vehículo (#45). **No** el estado: `activo` no es parte del DTO y mandarlo
     * responde 400. Ver `ActualizarVehiculoDto` y el endpoint de abajo.
     */
    @RequierePermiso('vehiculos/modificar')
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarVehiculoDto) {
        return this.vehiculosService.actualizar(id, cambios);
    }

    /**
     * Baja lógica (criterios 2 y 6 del #45). Endpoint aparte del PATCH general porque va por
     * `sp_Vehiculos_CambiarEstado`, que sólo puede tocar `Estado`: desactivar no puede
     * cambiarle de paso la placa al vehículo.
     *
     * Pide `vehiculos/desactivar`, el mismo permiso que el `DELETE`: es la misma capacidad
     * —sacar un vehículo de circulación— en su versión reversible. Esa clave **no existía en
     * el catálogo** y la agregó el #44 (§2.d de su documento).
     */
    @RequierePermiso('vehiculos/desactivar')
    @Patch(':id/estado')
    cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() datos: CambiarEstadoVehiculoDto) {
        return this.vehiculosService.cambiarEstado(id, datos.activo);
    }

    @RequierePermiso('vehiculos/desactivar')
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(@Param('id', ParseIntPipe) id: number) {
        return this.vehiculosService.eliminar(id);
    }
}
