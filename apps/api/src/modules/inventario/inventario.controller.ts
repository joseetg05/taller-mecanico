import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { InventarioService } from './inventario.service';
import { ActualizarBodegaDto, CambiarEstadoBodegaDto, CrearBodegaDto } from './dto/bodega.dto';
import { RegistrarMovimientoDto } from './dto/movimiento.dto';
import { RegistrarAjusteDto, RegistrarDanioDto } from './dto/ajuste.dto';
import { AutorizarNegativoDto } from './dto/autorizar-negativo.dto';
import { RegistrarTrasladoDto } from './dto/traslado.dto';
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
@Controller('inventario')
export class InventarioController {
    constructor(private readonly inventarioService: InventarioService) {}

    @RequierePermiso('inventario/consultar')
    @Get('bodegas')
    listar() {
        return this.inventarioService.listarBodegas();
    }

    /**
     * Los nueve tipos (#87, criterio 2). **Antes de `bodegas/:id`** no hace falta —son rutas distintas—
     * pero sí antes de cualquier `:id` suelto: por eso el controlador no tiene ninguno.
     */
    @RequierePermiso('inventario/consultar')
    @Get('tipos-movimiento')
    listarTiposDeMovimiento() {
        return this.inventarioService.listarTiposDeMovimiento();
    }

    /**
     * Los movimientos con sus filtros (#87).
     *
     * `desde` y `hasta` son **días del taller**, no instantes: el procedimiento traduce el borde a UTC.
     * Mandar un instante local los correría seis horas — el defecto que el #64 pagó.
     */
    @RequierePermiso('inventario/consultar')
    @Get('movimientos')
    listarMovimientos(
        @Query('productoId') productoId?: string,
        @Query('bodegaId') bodegaId?: string,
        @Query('tipoMovimientoId') tipoMovimientoId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string
    ) {
        return this.inventarioService.listarMovimientos({
            productoId: productoId ? Number(productoId) : undefined,
            bodegaId: bodegaId ? Number(bodegaId) : undefined,
            tipoMovimientoId: tipoMovimientoId ? Number(tipoMovimientoId) : undefined,
            desde,
            hasta
        });
    }

    /**
     * La existencia por producto y bodega (#87, criterio 5).
     *
     * Es lo que el diálogo de alta muestra **antes** de confirmar, y lo que hay que poder ver después.
     * Incluye los pares sin fila —existencia `0`— porque el producto que nunca estuvo en esa bodega es
     * justo el que hay que poder elegir para una entrada (§2.b).
     */
    @RequierePermiso('inventario/consultar')
    @Get('existencias')
    listarExistencias(@Query('productoId') productoId?: string, @Query('bodegaId') bodegaId?: string) {
        return this.inventarioService.listarExistencias(productoId ? Number(productoId) : undefined, bodegaId ? Number(bodegaId) : undefined);
    }

    /**
     * Registro de un movimiento (#87, criterios 1, 3 y 4).
     *
     * Pide `inventario/ajustar` —la clave de escritura del módulo, que ya existía— y **la autorización
     * del negativo la resuelve el servicio con los permisos de la sesión**: una bandera del cuerpo no
     * autoriza nada.
     *
     * El **traslado se rechaza** acá: toca dos bodegas y son dos movimientos (#89).
     */
    @RequierePermiso('inventario/ajustar')
    @Post('movimientos')
    registrarMovimiento(@Body() datos: RegistrarMovimientoDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.registrarMovimiento(datos, actual, direccionIpDe(peticion));
    }

    /**
     * Ajuste de inventario (#88, criterios 1, 2 y 5).
     *
     * **La misma clave que el movimiento general**, `inventario/ajustar`: el criterio 2 habla de «el
     * permiso de registrar ajustes de inventario», y esa es. No se crea una nueva.
     *
     * La cantidad va **con signo** y el tipo lo elige el procedimiento: si llegara desde la petición, un
     * «ajuste» podría registrarse como «compra».
     */
    @RequierePermiso('inventario/ajustar')
    @Post('ajustes')
    registrarAjuste(@Body() datos: RegistrarAjusteDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.registrarAjuste(datos, actual, direccionIpDe(peticion));
    }

    /**
     * Baja por producto dañado (#88, criterio 3).
     *
     * Endpoint aparte del ajuste aunque el camino sea el mismo: **son dos hechos distintos del negocio**
     * y el tipo de movimiento tiene que decirlo. Un «ajuste negativo» y un «producto dañado» se buscan
     * distinto cuando el inventario no cuadra.
     */
    @RequierePermiso('inventario/ajustar')
    @Post('danios')
    registrarDanio(@Body() datos: RegistrarDanioDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.registrarDanio(datos, actual, direccionIpDe(peticion));
    }

    /**
     * Traslado entre bodegas (#89).
     *
     * **La misma clave que el movimiento y el ajuste**: `inventario/ajustar`. Mover material entre
     * bodegas es una escritura de inventario, no una capacidad aparte.
     *
     * Devuelve **las dos filas del par**: el traslado es una salida y una entrada ligadas por su
     * documento, y mostrar sólo una haría creer que el material desapareció.
     */
    @RequierePermiso('inventario/ajustar')
    @Post('traslados')
    registrarTraslado(@Body() datos: RegistrarTrasladoDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.registrarTraslado(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Autoriza una salida que deja la existencia en negativo (#93).
     *
     * **Se implementó como autorización en el momento, no como solicitud diferida** (§2.a del
     * documento): el criterio 1 dice «ofrecer solicitar autorización» y un flujo de aprobación real
     * necesitaría tabla de solicitudes, estado, destinatario y pantalla de pendientes — nada de eso
     * está descrito en ningún criterio. En un taller el supervisor está en el mismo local.
     *
     * La clave es `inventario/autorizar-negativo`, la que creó el #68 y que el #93 confirma como
     * definitiva (T5 de `docs/DUDAS-66-90.md`). **El guard es la autorización**: el cuerpo no trae
     * ninguna bandera que la conceda.
     */
    @RequierePermiso('inventario/autorizar-negativo')
    @Post('autorizar-negativo')
    autorizarNegativo(@Body() datos: AutorizarNegativoDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.autorizarNegativo(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * El kardex de un producto (#92, criterios 1, 2 y 3).
     *
     * **`productoId` es obligatorio**: sin producto el kardex no significa nada, y devolver «todos los
     * movimientos» sería el listado del #87 con otro nombre. Se valida acá y no en el procedimiento
     * para que la falta de un parámetro sea **400 del validador** y no un error de la base.
     *
     * `sinPaginar=true` es para la exportación del criterio 4: baja **lo filtrado**, no la página.
     */
    @RequierePermiso('inventario/consultar')
    @Get('kardex')
    consultarKardex(
        @Query('productoId', ParseIntPipe) productoId: number,
        @Query('bodegaId') bodegaId?: string,
        @Query('tipoMovimientoId') tipoMovimientoId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string,
        @Query('sinPaginar') sinPaginar?: string
    ) {
        return this.inventarioService.consultarKardex({
            productoId,
            bodegaId: bodegaId ? Number(bodegaId) : undefined,
            tipoMovimientoId: tipoMovimientoId ? Number(tipoMovimientoId) : undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined,
            sinPaginar: sinPaginar === 'true'
        });
    }

    /**
     * Los productos bajo mínimo (#91, criterios 2 y 5).
     *
     * Antes de `bodegas/:id` no importa —rutas distintas— pero sí está **antes de cualquier `:id`
     * suelto**, como el resto de este controlador.
     *
     * Alcanza `inventario/consultar`: es la misma clave que decide a quién le llega la alerta del #90,
     * así que quien recibe el aviso puede abrir el detalle.
     */
    @RequierePermiso('inventario/consultar')
    @Get('bajo-minimo')
    listarBajoMinimo() {
        return this.inventarioService.listarBajoMinimo();
    }

    /**
     * Las alertas de existencia mínima (#90, criterio 5).
     *
     * Se filtran por el usuario de la sesión y no por parámetro: una alerta es de quien la recibió, y
     * dejar el id en la URL permitiría leer el buzón de otro.
     */
    @RequierePermiso('inventario/consultar')
    @Get('alertas')
    listarAlertas(@UsuarioActual() actual: UsuarioDeLaPeticion, @Query('soloNoLeidas') soloNoLeidas?: string) {
        return this.inventarioService.listarAlertas(actual.usuarioId, soloNoLeidas === 'true');
    }

    @RequierePermiso('inventario/consultar')
    @Patch('alertas/:id/leida')
    marcarAlertaLeida(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.inventarioService.marcarAlertaLeida(id, actual.usuarioId);
    }

    @RequierePermiso('inventario/consultar')
    @Get('bodegas/:id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.inventarioService.obtenerBodega(id);
    }

    @RequierePermiso('inventario/bodegas')
    @Post('bodegas')
    crear(@Body() datos: CrearBodegaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.inventarioService.crearBodega(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    @RequierePermiso('inventario/bodegas')
    @Patch('bodegas/:id')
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
    @Patch('bodegas/:id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoBodegaDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.inventarioService.cambiarEstadoBodega(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
