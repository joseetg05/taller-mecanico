import { Module } from '@nestjs/common';
import { PagosController } from './pagos.controller';
import { PagosService } from './pagos.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';
import { FacturasModule } from '../facturas/facturas.module';

/**
 * Módulo de pagos (#111 al #113).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/pagos.sql`. Importa `FacturasModule` para
 * recargar la factura después de cobrar, no para recalcular nada.
 */
@Module({
    imports: [BitacorasModule, FacturasModule],
    controllers: [PagosController],
    providers: [PagosService],
    exports: [PagosService]
})
export class PagosModule {}
