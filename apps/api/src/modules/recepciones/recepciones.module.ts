import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RecepcionesController } from './recepciones.controller';
import { RecepcionesService } from './recepciones.service';
import { Recepcion } from './recepcion.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Recepcion])],
    controllers: [RecepcionesController],
    providers: [RecepcionesService],
    exports: [RecepcionesService]
})
export class RecepcionesModule {}
