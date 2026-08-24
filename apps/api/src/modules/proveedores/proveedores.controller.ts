import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { ProveedoresService } from './proveedores.service';
import { ActualizarProveedorDto, CambiarEstadoProveedorDto, CrearProveedorDto } from './dto/proveedor.dto';
import { ActualizarPrecioCompraDto, AsignarProductoDto, ContactoProveedorDto } from './dto/asociacion.dto';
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

    /* ----------------------------------------------------------------
       #96 — Compras y saldos del proveedor
       ---------------------------------------------------------------- */

    /**
     * Las compras del proveedor (#96, criterios 1 y 3).
     *
     * `desde` y `hasta` son **días del taller**, no instantes: el procedimiento traduce el borde a UTC.
     */
    @RequierePermiso('proveedores/consultar')
    @Get(':id/compras')
    listarCompras(
        @Param('id', ParseIntPipe) id: number,
        @Query('estadoCompraId') estadoCompraId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('soloConSaldo') soloConSaldo?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        return this.proveedoresService.listarCompras(id, {
            estadoCompraId: estadoCompraId ? Number(estadoCompraId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            soloConSaldo: soloConSaldo === 'true',
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    /** El total adeudado y el detalle, **en la misma llamada** (§2.c): sumarlo dos veces da distinto. */
    @RequierePermiso('proveedores/consultar')
    @Get(':id/saldos')
    obtenerSaldos(@Param('id', ParseIntPipe) id: number) {
        return this.proveedoresService.obtenerSaldos(id);
    }

    /* ----------------------------------------------------------------
       #95 — Productos suministrados del proveedor
       ---------------------------------------------------------------- */

    @RequierePermiso('proveedores/consultar')
    @Get(':id/productos')
    listarProductos(@Param('id', ParseIntPipe) id: number) {
        return this.proveedoresService.listarProductos(id);
    }

    /**
     * Criterio 1. **Rechaza el duplicado** con el literal del criterio 3 en vez de corregir el precio:
     * para eso está el `PATCH` de abajo (§2.b).
     *
     * Usa `proveedores/modificar`: asociar productos es editar el proveedor, no un permiso aparte —el
     * criterio no pide uno y crear claves de más las deja sin asignar en la mitad de los roles—.
     */
    @RequierePermiso('proveedores/modificar')
    @Post(':id/productos')
    asignarProducto(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AsignarProductoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.asignarProducto(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /** §2.b — el costo de referencia cambia; sin esto habría que borrar y volver a crear. */
    @RequierePermiso('proveedores/modificar')
    @Patch(':id/productos/:productoId')
    actualizarPrecio(
        @Param('id', ParseIntPipe) id: number,
        @Param('productoId', ParseIntPipe) productoId: number,
        @Body() datos: ActualizarPrecioCompraDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.actualizarPrecio(id, productoId, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /** Criterio 5. **Las dos claves en la ruta**: la tabla no tiene id propio. */
    @RequierePermiso('proveedores/modificar')
    @Delete(':id/productos/:productoId')
    eliminarProducto(
        @Param('id', ParseIntPipe) id: number,
        @Param('productoId', ParseIntPipe) productoId: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.eliminarProducto(id, productoId, actual.usuarioId, direccionIpDe(peticion));
    }

    /* ----------------------------------------------------------------
       #95 — Contactos del proveedor
       ---------------------------------------------------------------- */

    @RequierePermiso('proveedores/consultar')
    @Get(':id/contactos')
    listarContactos(@Param('id', ParseIntPipe) id: number) {
        return this.proveedoresService.listarContactos(id);
    }

    @RequierePermiso('proveedores/modificar')
    @Post(':id/contactos')
    agregarContacto(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ContactoProveedorDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.agregarContacto(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('proveedores/modificar')
    @Patch(':id/contactos/:contactoId')
    actualizarContacto(
        @Param('contactoId', ParseIntPipe) contactoId: number,
        @Body() datos: ContactoProveedorDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.actualizarContacto(contactoId, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('proveedores/modificar')
    @Delete(':id/contactos/:contactoId')
    eliminarContacto(
        @Param('contactoId', ParseIntPipe) contactoId: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.proveedoresService.eliminarContacto(contactoId, actual.usuarioId, direccionIpDe(peticion));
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
