import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { CotizacionesService } from './cotizaciones.service';
import { CrearCotizacionDto } from './dto/crear-cotizacion.dto';
import { ActualizarCotizacionDto } from './dto/actualizar-cotizacion.dto';
import { ResolverCotizacionDto } from './dto/resolver-cotizacion.dto';
import { ConvertirCotizacionDto } from './dto/convertir-cotizacion.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';

/**
 * Cotizaciones (#60 a #64).
 *
 * **Las cuatro claves de permiso son nuevas**: el catálogo (#22) no tenía módulo `cotizaciones` —sí
 * tiene `ordenes/*`, `facturas/*` y `diagnosticos/*`—, así que este tiquete las agrega en
 * `sql/procedimientos/cotizaciones.sql` y las asigna a los roles que ya tienen la capacidad
 * equivalente. Sexta vez que pasa en estas fases; queda anotado en `docs/DUDAS-41-65.md`.
 *
 *   - `cotizaciones/consultar`        — leer (#60 y #64)
 *   - `cotizaciones/registrar`        — generar (#60) y modificar (#61)
 *   - `cotizaciones/resolver`         — aprobar o rechazar (#62)
 *   - `cotizaciones/aplicar-descuento` — el criterio 3 del #60
 */
@Controller('cotizaciones')
export class CotizacionesController {
    constructor(private readonly cotizacionesService: CotizacionesService) {}

    @RequierePermiso('cotizaciones/consultar')
    @Get()
    listar(
        @Query('diagnosticoId') diagnosticoId?: string,
        @Query('clienteId') clienteId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('estadoCotizacionId') estadoCotizacionId?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string
    ) {
        return this.cotizacionesService.listar({
            diagnosticoId: diagnosticoId ? Number(diagnosticoId) : undefined,
            clienteId: clienteId ? Number(clienteId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            estadoCotizacionId: estadoCotizacionId ? Number(estadoCotizacionId) : undefined,
            desde,
            hasta
        });
    }

    /**
     * La precarga del criterio 1. **Va antes de `:id`** en el archivo por claridad, aunque
     * `precarga/:diagnosticoId` no colisiona con `:id` porque el primer segmento es literal.
     *
     * Pide `cotizaciones/registrar` y no `consultar`: es el primer paso de generar una cotización, y
     * ya aplica la regla del criterio 5 —si el diagnóstico no está aprobado, responde 409 acá y no
     * cuando el usuario ya llenó el formulario.
     */
    @RequierePermiso('cotizaciones/registrar')
    @Get('precarga/:diagnosticoId')
    precargar(@Param('diagnosticoId', ParseIntPipe) diagnosticoId: number) {
        return this.cotizacionesService.precargar(diagnosticoId);
    }

    /**
     * El catálogo de estados. **Antes de `:id`**: al revés, Nest tomaría `estados` como un id y el
     * `ParseIntPipe` respondería 400.
     */
    @RequierePermiso('cotizaciones/consultar')
    @Get('estados')
    listarEstados() {
        return this.cotizacionesService.listarEstados();
    }

    @RequierePermiso('cotizaciones/consultar')
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.cotizacionesService.obtener(id);
    }

    /**
     * Alta (#60). El consecutivo y los totales los pone el procedimiento; el estado inicial es
     * `'Pendiente'`.
     *
     * El permiso de descuento **no se pide como permiso del endpoint**: si lo fuera, nadie sin él
     * podría generar una cotización sin descuento. Se mira sobre el usuario de la sesión y se le
     * pasa al procedimiento como bandera.
     */
    @RequierePermiso('cotizaciones/registrar')
    @Post()
    crear(@Body() datos: CrearCotizacionDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.cotizacionesService.crear(datos, actual, direccionIpDe(peticion));
    }

    /**
     * Edición (#61, criterios 1, 2 y 4). **No** el estado.
     *
     * Pide `cotizaciones/registrar`, la misma clave que el alta: generar y corregir una cotización
     * son la misma capacidad, y el criterio no distingue.
     */
    @RequierePermiso('cotizaciones/registrar')
    @Patch(':id')
    actualizar(@Param('id', ParseIntPipe) id: number, @Body() cambios: ActualizarCotizacionDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.cotizacionesService.actualizar(id, cambios, actual, direccionIpDe(peticion));
    }

    /**
     * Envío al cliente (#61, criterio 3).
     *
     * `POST` y no `PATCH`, por lo mismo que la aprobación del #57: enviar no es editar un campo, es
     * ejecutar una acción de negocio con su regla, su auditoría obligatoria y su literal.
     *
     * **No manda ningún correo**: registra la fecha y cambia el estado. Ver `docs/DUDAS-41-65.md`.
     */
    @RequierePermiso('cotizaciones/registrar')
    @Post(':id/envio')
    registrarEnvio(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.cotizacionesService.registrarEnvio(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Resolución (#62): aprobar total, aprobar parcial o rechazar.
     *
     * Pide **`cotizaciones/resolver`**, una de las cuatro claves que el #60 agregó al catálogo. No se
     * reusó `cotizaciones/registrar`: **generar una cotización y decidir si el cliente la acepta no
     * son la misma capacidad** — la historia pone lo primero en el mecánico y lo segundo en quien
     * atiende al cliente. Está asignada a Administrador, Supervisor y Vendedor.
     *
     * `POST` y no `PATCH`, por lo mismo que la aprobación del #57 y el envío del #61: es una acción
     * de negocio con su regla, su auditoría y su literal.
     */
    @RequierePermiso('cotizaciones/resolver')
    @Post(':id/resolucion')
    resolver(@Param('id', ParseIntPipe) id: number, @Body() datos: ResolverCotizacionDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.cotizacionesService.resolver(id, datos, actual, direccionIpDe(peticion));
    }

    /**
     * Conversión en orden de trabajo (#63).
     *
     * Pide **`ordenes/registrar`** y no una clave de cotizaciones: lo que se está creando es una
     * orden. Quien puede convertir es quien puede abrir trabajo en el taller, no quien puede
     * presupuestarlo.
     *
     * Devuelve **la orden**, para que el front redirija a su detalle (criterio 5).
     */
    @RequierePermiso('ordenes/registrar')
    @Post(':id/convertir')
    convertirEnOrden(@Param('id', ParseIntPipe) id: number, @Body() datos: ConvertirCotizacionDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.cotizacionesService.convertirEnOrden(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
