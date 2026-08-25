import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { NotificacionesController } from './notificaciones.controller';
import { NotificacionesService } from './notificaciones.service';
import { CorreoService } from './correo.service';
import { EnvioAutomaticoDeCorreoInterceptor } from './envio-automatico.interceptor';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de notificaciones (#118 al #120).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/notificaciones.sql`, que además es **el único
 * lugar del proyecto que inserta en `Notificaciones`** desde el #118.
 *
 * `EnvioAutomaticoDeCorreoInterceptor` va como `APP_INTERCEPTOR`: aunque se declare acá, Nest lo aplica
 * a **toda** la API, no sólo a este módulo — es la forma de engancharlo una sola vez en vez de en cada
 * controlador que puede generar una notificación.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [NotificacionesController],
    providers: [NotificacionesService, CorreoService, { provide: APP_INTERCEPTOR, useClass: EnvioAutomaticoDeCorreoInterceptor }],
    exports: [NotificacionesService]
})
export class NotificacionesModule {}
