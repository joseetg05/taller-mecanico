import { Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { NotificacionesService } from './notificaciones.service';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';

/**
 * Notificaciones (#118 al #120).
 *
 * **No hay una clave `notificaciones/…`**, y no se crea: la campana es de cada usuario y sólo muestra lo
 * que ya le fue dirigido. La clave del guard es `inicio/consultar`, que tiene todo el que puede entrar al
 * panel; el filtro real es `UsuarioDestinoID`, en SQL.
 */
@Controller('notificaciones')
export class NotificacionesController {
    constructor(private readonly notificacionesService: NotificacionesService) {}

    /** **Antes de `:id`**: si no, `tipos` se toma como un id. */
    @RequierePermiso('inicio/consultar')
    @Get('tipos')
    listarTipos() {
        return this.notificacionesService.listarTipos();
    }

    @RequierePermiso('inicio/consultar')
    @Get()
    listar(
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Query('soloNoLeidas') soloNoLeidas?: string,
        @Query('tipoNotificacionId') tipoNotificacionId?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string
    ) {
        /* De quién son las notificaciones sale de la sesión, **nunca del cuerpo** (trampa 4). */
        return this.notificacionesService.listar(actual.usuarioId, {
            soloNoLeidas: soloNoLeidas === 'true',
            tipoNotificacionId: tipoNotificacionId ? Number(tipoNotificacionId) : undefined,
            pagina: pagina ? Number(pagina) : undefined,
            tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
        });
    }

    @RequierePermiso('inicio/consultar')
    @Patch(':id/leida')
    marcarLeida(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.notificacionesService.marcarLeida(id, actual.usuarioId);
    }

    /** #119, criterio 5 — con confirmación en la pantalla; acá sólo se ejecuta. */
    @RequierePermiso('inicio/consultar')
    @Patch('leidas')
    marcarTodasLeidas(@UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.notificacionesService.marcarTodasLeidas(actual.usuarioId);
    }

    /**
     * #118 — el barrido de eventos.
     *
     * Va con `inventario/ajustar` —una clave de operación, no de consulta— porque **escribe**: no
     * corresponde que cualquiera que puede ver el panel dispare la generación para todo el taller.
     */
    @RequierePermiso('inventario/ajustar')
    @Post('generar')
    @ApiOperation({
        summary: 'Genera las notificaciones automáticas pendientes',
        description:
            'Ocho de los nueve eventos del criterio 1. «Saldos vencidos» no se puede: Facturas no tiene fecha de vencimiento. Idempotente.'
    })
    generarPendientes() {
        return this.notificacionesService.generarPendientes();
    }

    /**
     * #120 — manda por correo las notificaciones pendientes de los tipos configurados.
     *
     * **Desacoplado del negocio**: no corre dentro de la transacción que generó la notificación. Con el
     * correo sin configurar devuelve `activo: false` y no falla: la API no se cae por un SMTP ausente.
     */
    @RequierePermiso('inventario/ajustar')
    @Post('enviar-correos')
    @ApiOperation({
        summary: 'Envía por correo las notificaciones pendientes',
        description:
            'Los tipos que se envían salen de CORREO_TIPOS: TiposNotificaciones no tiene una columna que lo marque. Sin correo del usuario, se omite sin error.'
    })
    enviarPendientes() {
        return this.notificacionesService.enviarPendientes();
    }
}
