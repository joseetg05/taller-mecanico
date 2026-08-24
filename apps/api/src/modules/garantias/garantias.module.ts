import { Module } from '@nestjs/common';
import { GarantiasController } from './garantias.controller';
import { GarantiasService } from './garantias.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de garantías (#114 al #117).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/garantias.sql`.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [GarantiasController],
    providers: [GarantiasService],
    exports: [GarantiasService]
})
export class GarantiasModule {}
