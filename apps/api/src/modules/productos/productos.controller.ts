import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { ProductosService } from './productos.service';
import { AgregarCompatibilidadDto } from './dto/compatibilidad.dto';
import { CrearProductoDto } from './dto/crear-producto.dto';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto';
import { CambiarEstadoProductoDto } from './dto/cambiar-estado-producto.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

/**
 * Productos, compatibilidad con vehículos (#83) y catálogo completo (#82).
 *
 * Las claves `productos/*` las estrenó el #83; el #82 las reutiliza.
 */
@ApiTags('Productos')
@ApiErroresDeSesion()
@Controller('productos')
export class ProductosController {
    constructor(private readonly productosService: ProductosService) {}

    /* ============================================================
       LECTURA — heredado del #83
       ============================================================ */

    /**
     * El catálogo, con el filtro del criterio 4 (#83).
     *
     * `compatibleConVehiculo` marca cada producto; `soloCompatibles` además filtra.
     * `proveedorId` filtra por proveedor que suministra el producto (#95).
     */
    @RequierePermiso('productos/consultar')
    @ApiOperation({ summary: 'Listar productos del catálogo' })
    @Get()
    listar(
        @Query('compatibleConVehiculo') compatibleConVehiculo?: string,
        @Query('soloCompatibles') soloCompatibles?: string,
        @Query('proveedorId') proveedorId?: string
    ) {
        return this.productosService.listar(
            compatibleConVehiculo ? Number(compatibleConVehiculo) : undefined,
            soloCompatibles === 'true',
            proveedorId ? Number(proveedorId) : undefined
        );
    }

    @RequierePermiso('productos/consultar')
    @ApiOperation({ summary: 'Obtener un producto por ID' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.productosService.obtener(id);
    }

    /* ============================================================
       ESCRITURA — #82: alta, edición, estado, eliminación
       ============================================================ */

    @RequierePermiso('productos/registrar')
    @ApiOperation({ summary: 'Registrar un producto' })
    @Post()
    crear(
        @Body() datos: CrearProductoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.productosService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('productos/modificar')
    @ApiOperation({ summary: 'Modificar un producto' })
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ActualizarProductoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.productosService.actualizar(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('productos/desactivar')
    @ApiOperation({ summary: 'Activar o desactivar un producto' })
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoProductoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.productosService.cambiarEstado(id, datos.estado, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('productos/desactivar')
    @ApiOperation({ summary: 'Eliminar un producto' })
    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    eliminar(
        @Param('id', ParseIntPipe) id: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.productosService.eliminar(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ============================================================
       COMPATIBILIDAD — heredado del #83
       ============================================================ */

    @RequierePermiso('productos/consultar')
    @ApiOperation({ summary: 'Listar compatibilidades de un producto con vehículos' })
    @Get(':id/compatibilidades')
    listarCompatibilidades(@Param('id', ParseIntPipe) id: number) {
        return this.productosService.listarCompatibilidades(id);
    }

    @RequierePermiso('productos/modificar')
    @ApiOperation({ summary: 'Agregar compatibilidad con vehículo' })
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
     * La ruta lleva las dos claves del vehículo y no un id de compatibilidad,
     * porque la tabla no tiene columna de identificador propio (§2.a del #83).
     */
    @RequierePermiso('productos/modificar')
    @ApiOperation({ summary: 'Eliminar compatibilidad con vehículo' })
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
