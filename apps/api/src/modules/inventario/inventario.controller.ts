import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { InventarioService } from './inventario.service';
import { ActualizarBodegaDto, CambiarEstadoBodegaDto, CrearBodegaDto } from './dto/bodega.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Inventario — bodegas (#86).
 *
 * Para **leer** alcanza `inventario/consultar`, que ya estaba repartida; para administrar hay una clave
 * nueva, **`inventario/bodegas`**. No se reusa `inventario/ajustar`: ajustar existencias (#88) no es lo
 * mismo que crear bodegas.
 *
 * **No hay `DELETE`**, y es deliberado: el criterio 6 no lista un `_Eliminar`, el proyecto no borra
 * catálogos —los desactiva— y borrar una bodega con movimientos rompería la trazabilidad que el #87
 * existe para dar. La lista devuelve `tieneMovimientos` para que la pantalla lo explique.
 */
@Controller('inventario/bodegas')
export class InventarioController {
    constructor(private readonly inventarioService: InventarioService) {}

    @RequierePermiso('inventario/consultar')
    @Get()
    listar() {
        return this.inventarioService.listarBodegas();
    }

    @RequierePermiso('inventario/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.inventarioService.obtenerBodega(id);
    }

    @RequierePermiso('inventario/bodegas')
    @Post()
    crear(@Body() datos: CrearBodegaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.crearBodega(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('inventario/bodegas')
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() cambios: ActualizarBodegaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.inventarioService.actualizarBodega(id, cambios, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Criterio 3 del #86. **Endpoint aparte**, como en usuarios, roles, clientes y vehículos: el estado
     * tiene una regla propia —no se desactiva con existencias— y por eso su propio camino. El `PATCH`
     * general no declara el campo, así que mandarlo ahí responde 400.
     */
    @RequierePermiso('inventario/bodegas')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoBodegaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.inventarioService.cambiarEstadoBodega(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
