import { Module } from '@nestjs/common';
import { TiposIdentificacionesController } from './tiposIdentificaciones.controller';
import { TiposIdentificacionesService } from './tiposIdentificaciones.service';

@Module({
    controllers: [TiposIdentificacionesController],
    providers: [TiposIdentificacionesService],
    exports: [TiposIdentificacionesService]
})
export class TiposIdentificacionesModule {}