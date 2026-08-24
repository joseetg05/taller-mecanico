import { Module } from '@nestjs/common';
import { VentasController } from './ventas.controller';
import { VentasService } from './ventas.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de ventas (#101, y base del #102 al #105).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/ventas.sql`.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [VentasController],
    providers: [VentasService],
    /* Lo consumen el #102 (comprobante), el #103 (devolución), el #104 (anular) y el #105 (consultar). */
    exports: [VentasService]
})
export class VentasModule {}
