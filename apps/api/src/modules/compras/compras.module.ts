import { Module } from '@nestjs/common';
import { ComprasController } from './compras.controller';
import { ComprasService } from './compras.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de compras (#97, y base del #98 al #100).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/compras.sql`.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [ComprasController],
    providers: [ComprasService],
    /* Lo consumen el #98 (confirmar), el #99 (anular) y el #100 (consultar). */
    exports: [ComprasService]
})
export class ComprasModule {}
