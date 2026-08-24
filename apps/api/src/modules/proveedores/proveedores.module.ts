import { Module } from '@nestjs/common';
import { ProveedoresController } from './proveedores.controller';
import { ProveedoresService } from './proveedores.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de proveedores (#94, y base del #95 al #100).
 *
 * **Sin entidades**: todo pasa por `sql/procedimientos/proveedores.sql`.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [ProveedoresController],
    providers: [ProveedoresService],
    /* Lo consumen el #95 (contactos y productos suministrados) y las compras del #96 al #100. */
    exports: [ProveedoresService]
})
export class ProveedoresModule {}
