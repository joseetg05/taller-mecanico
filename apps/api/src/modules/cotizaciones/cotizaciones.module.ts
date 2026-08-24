import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CotizacionesController } from './cotizaciones.controller';
import { CotizacionesService } from './cotizaciones.service';
import { Cotizaciones } from './cotizacion.entity';
import { BitacorasModule } from '../bitacoras/bitacoras.module';
import { OrdenesModule } from '../ordenes/ordenes.module';

@Module({
    /* `OrdenesModule` porque el #63 reusa el mapeo y el traductor de errores de ese módulo. */
    imports: [TypeOrmModule.forFeature([Cotizaciones]), BitacorasModule, OrdenesModule],
    controllers: [CotizacionesController],
    providers: [CotizacionesService],
    exports: [CotizacionesService]
})
export class CotizacionesModule {}
