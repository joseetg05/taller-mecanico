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
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErroresDeSesion } from '../../common/swagger/decoradores';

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
@ApiTags('Cotizaciones')
@ApiErroresDeSesion()
@Controller('cotizaciones')
export class CotizacionesController {
    constructor(private readonly cotizacionesService: CotizacionesService) {}

    @RequierePermiso('cotizaciones/consultar')
    @ApiOperation({ summary: 'Listar cotizaciones', description: 'Filtra por estado, cliente y rango de fechas. El rango se interpreta en hora del taller. Cada fila trae la marca de vencida calculada por el servidor: una cotización sin resolver cuya fecha ya pasó está vencida de hecho, aunque nadie haya cambiado su estado.' })
    @ApiQuery({ name: 'diagnosticoId', required: false, type: String })
    @ApiQuery({ name: 'clienteId', required: false, type: String })
    @ApiQuery({ name: 'vehiculoId', required: false, type: String })
    @ApiQuery({ name: 'estadoCotizacionId', required: false, type: String })
    @ApiQuery({ name: 'desde', required: false, type: String })
    @ApiQuery({ name: 'hasta', required: false, type: String })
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
    @ApiOperation({ summary: 'Precargar una cotización desde un diagnóstico', description: 'Devuelve cliente, vehículo y las líneas del diagnóstico con los precios vigentes del catálogo. Exige que el diagnóstico esté aprobado.' })
    @Get('precarga/:diagnosticoId')
    precargar(@Param('diagnosticoId', ParseIntPipe) diagnosticoId: number) {
        return this.cotizacionesService.precargar(diagnosticoId);
    }

    /**
     * El catálogo de estados. **Antes de `:id`**: al revés, Nest tomaría `estados` como un id y el
     * `ParseIntPipe` respondería 400.
     */
    @RequierePermiso('cotizaciones/consultar')
    @ApiOperation({ summary: 'Catálogo de estados de cotización', description: 'Con los identificadores de la base, incluido Aprobada parcialmente.' })
    @Get('estados')
    listarEstados() {
        return this.cotizacionesService.listarEstados();
    }

    @RequierePermiso('cotizaciones/consultar')
    @ApiOperation({ summary: 'Obtener una cotización', description: 'Con el desglose de servicios y repuestos, y el estado de aprobación de cada línea.' })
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
    @ApiOperation({ summary: 'Generar una cotización', description: 'Los totales los calcula el servidor: subtotal, impuesto por línea según el impuesto de cada servicio o producto, y el descuento restado del total. Un descuento por encima del límite configurado exige que el usuario tenga el permiso de aplicar descuentos; la autorización no viaja en el cuerpo, la resuelve el servidor con los permisos de la sesión.' })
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
    @ApiOperation({ summary: 'Modificar una cotización', description: 'Sólo en Pendiente o Enviada. Editar no refresca los precios contra el catálogo: eso rompería la trazabilidad de lo que el cliente vio.' })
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
    @ApiOperation({ summary: 'Registrar el envío al cliente', description: 'No manda ningún correo: registra la fecha en la bitácora y deja el estado en Enviada. Se puede reenviar, y cada envío deja su propio registro; no se puede enviar una cotización cuya fecha de vencimiento ya pasó.' })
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
    @ApiOperation({ summary: 'Registrar la aprobación o el rechazo', description: 'Aprobación total, parcial —eligiendo qué líneas quedan autorizadas— o rechazo con motivo. Una parcial que abarca todas las líneas queda Aprobada, no parcialmente. Si la cotización está vencida hay que confirmarlo explícitamente en la petición.' })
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
    @ApiOperation({
        summary: 'Convertir la cotización en orden de trabajo',
        description:
            'Copia a la orden **únicamente las líneas aprobadas** —el resto se conserva en la cotización marcado como no aprobado— y delega el alta en el procedimiento de órdenes, que es el único que inserta en esa tabla. Una cotización sin aprobar responde 409, y una que ya generó su orden también, diciendo el código de la existente para poder abrirla.'
    })
    @Post(':id/convertir')
    convertirEnOrden(@Param('id', ParseIntPipe) id: number, @Body() datos: ConvertirCotizacionDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.cotizacionesService.convertirEnOrden(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
