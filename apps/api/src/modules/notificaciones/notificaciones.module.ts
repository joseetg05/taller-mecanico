import { Module } from '@nestjs/common';
import { NotificacionesController } from './notificaciones.controller';
import { NotificacionesService } from './notificaciones.service';

/**
 * Módulo de notificaciones (#118 al #120).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/notificaciones.sql`, que además es **el único
 * lugar del proyecto que inserta en `Notificaciones`** desde el #118.
 */
@Module({
    controllers: [NotificacionesController],
    providers: [NotificacionesService],
    exports: [NotificacionesService]
})
export class NotificacionesModule {}
