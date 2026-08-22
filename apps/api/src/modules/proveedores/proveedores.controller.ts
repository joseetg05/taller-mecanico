import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { ProveedoresService } from './proveedores.service';
import { ActualizarProveedorDto, CambiarEstadoProveedorDto, CrearProveedorDto } from './dto/proveedor.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Proveedores (#94).
 *
 * Cuatro claves nuevas —`proveedores/consultar`, `/registrar`, `/modificar`, `/desactivar`—, creadas
 * **y asignadas** en `sql/procedimientos/proveedores.sql`: una clave sin fila en `PermisosXRoles` da
 * 403 hasta al administrador (el defecto del #44).
 *
 * **No hay `DELETE`**: ver el comentario del servicio.
 */
@Controller('proveedores')
export class ProveedoresController {
    constructor(private readonly proveedoresService: ProveedoresService) {}

    /**
     * `soloActivos=true` es lo que consume el catálogo de compras (criterio 4): un proveedor
     * desactivado no se ofrece en compras nuevas, pero sigue en la lista de administración.
     */
    @RequierePermiso('proveedores/consultar')
    @Get()
    listar(@Query('soloActivos') soloActivos?: string) {
        return this.proveedoresService.listar(soloActivos === 'true');
    }

    /** **Antes de `:id`**: si no, `disponibilidad` se toma como un id y da 400 (§ruta suelta). */
    @RequierePermiso('proveedores/consultar')
    @Get('disponibilidad')
    @ApiOperation({ summary: 'Criterio 3: avisa de la identificación repetida antes de guardar.' })
    validarIdentificacion(@Query('identificacion') identificacion: string, @Query('proveedorId') proveedorId?: string) {
        return this.proveedoresService.validarIdentificacion(identificacion ?? '', proveedorId ? Number(proveedorId) : undefined);
    }

    @RequierePermiso('proveedores/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.proveedoresService.obtener(id);
    }

    @RequierePermiso('proveedores/registrar')
    @Post()
    crear(@Body() datos: CrearProveedorDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.proveedoresService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('proveedores/modificar')
    @Patch(':id')
    actualizar(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ActualizarProveedorDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.actualizar(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Criterio 4. **Clave propia** (`proveedores/desactivar`) y no `modificar`: sacar un proveedor de
     * circulación no es lo mismo que corregirle el teléfono.
     */
    @RequierePermiso('proveedores/desactivar')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoProveedorDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.cambiarEstado(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
