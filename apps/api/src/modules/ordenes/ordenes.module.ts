import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdenesController } from './ordenes.controller';
import { OrdenesService } from './ordenes.service';
import { OrdenTrabajo } from './orden-trabajo.entity';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

@Module({
    imports: [TypeOrmModule.forFeature([OrdenTrabajo]), BitacorasModule],
    controllers: [OrdenesController],
    providers: [OrdenesService],
    /* Lo exporta porque el #63 —convertir una cotización en orden— consume este servicio. */
    exports: [OrdenesService]
})
export class OrdenesModule {}
