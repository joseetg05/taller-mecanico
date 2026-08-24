import { Module } from '@nestjs/common';
import { FacturasController } from './facturas.controller';
import { FacturasService } from './facturas.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de facturación (#106, y base del #107 al #110).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/facturas.sql`, que **estrenó el #102** porque
 * necesitó emitir facturas antes de que este módulo existiera.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [FacturasController],
    providers: [FacturasService],
    /* Lo consumen el #107 (saldo), el #108 (anular), el #109 (PDF) y el #110. */
    exports: [FacturasService]
})
export class FacturasModule {}
