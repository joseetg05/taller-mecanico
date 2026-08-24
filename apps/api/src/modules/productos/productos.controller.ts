import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { ProductosService } from './productos.service';
import { AgregarCompatibilidadDto } from './dto/compatibilidad.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Productos y compatibilidad con vehículos (#83).
 *
 * **Las claves `productos/*` las estrena este tiquete** —el catálogo no tenía ninguna—, con `NOT EXISTS`
 * para que el #82, que es su dueño, no las duplique. **Coordinar los nombres**: el `NOT EXISTS` evita
 * filas repetidas, no evita dos nombres para la misma capacidad.
 */
@Controller('productos')
export class ProductosController {
    constructor(private readonly productosService: ProductosService) {}

    /**
     * El catálogo, con **el filtro del criterio 4**.
     *
     * `compatibleConVehiculo` marca cada producto; `soloCompatibles` además filtra. Están separados a
     * propósito: hoy la tabla de compatibilidades está **vacía**, así que filtrar de una dejaría la
     * búsqueda de repuestos de la orden (#68) sin resultados y parecería rota.
     */
    @RequierePermiso('productos/consultar')
    @Get()
    listar(
        @Query('compatibleConVehiculo') compatibleConVehiculo?: string,
        @Query('soloCompatibles') soloCompatibles?: string,
        /* #95, criterio 4: **opcional**. Sin él la compra del #97 se quedaría sin productos. */
        @Query('proveedorId') proveedorId?: string
    ) {
        return this.productosService.listar(
            compatibleConVehiculo ? Number(compatibleConVehiculo) : undefined,
            soloCompatibles === 'true',
            proveedorId ? Number(proveedorId) : undefined
        );
    }

    @RequierePermiso('productos/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.productosService.obtener(id);
    }

    @RequierePermiso('productos/consultar')
    @Get(':id/compatibilidades')
    listarCompatibilidades(@Param('id', ParseIntPipe) id: number) {
        return this.productosService.listarCompatibilidades(id);
    }

    /** Criterios 1, 2 y 3 del #83. */
    @RequierePermiso('productos/modificar')
    @Post(':id/compatibilidades')
    agregarCompatibilidad(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarCompatibilidadDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.productosService.agregarCompatibilidad(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Criterios 5 y 6 del #83.
     *
     * **La ruta lleva las dos claves del vehículo y no un id de compatibilidad**, porque la tabla no
     * tiene columna de identificador propio (§2.a). Es el único borrado del proyecto con esta forma, y
     * conviene que la URL lo diga.
     */
    @RequierePermiso('productos/modificar')
    @Delete(':id/compatibilidades/:marcaVehiculoId/:modeloVehiculoId')
    eliminarCompatibilidad(
        @Param('id', ParseIntPipe) id: number,
        @Param('marcaVehiculoId', ParseIntPipe) marcaVehiculoId: number,
        @Param('modeloVehiculoId', ParseIntPipe) modeloVehiculoId: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.productosService.eliminarCompatibilidad(id, marcaVehiculoId, modeloVehiculoId, actual.usuarioId, direccionIpDe(peticion));
    }
}
