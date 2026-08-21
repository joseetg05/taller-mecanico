import { Module } from '@nestjs/common';
import { InventarioController } from './inventario.controller';
import { InventarioService } from './inventario.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de inventario (#86, y base del #87 al #90).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/inventario.sql`.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [InventarioController],
    providers: [InventarioService],
    /* Lo exportan los tiquetes siguientes del módulo: movimientos, ajustes, traslados y automático. */
    exports: [InventarioService]
})
export class InventarioModule {}
