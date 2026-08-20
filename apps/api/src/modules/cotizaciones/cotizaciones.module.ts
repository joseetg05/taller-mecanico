import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CotizacionesController } from './cotizaciones.controller';
import { CotizacionesService } from './cotizaciones.service';
import { Cotizacion } from './cotizacion.entity';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

@Module({
    imports: [TypeOrmModule.forFeature([Cotizacion]), BitacorasModule],
    controllers: [CotizacionesController],
    providers: [CotizacionesService],
    exports: [CotizacionesService]
})
export class CotizacionesModule {}
