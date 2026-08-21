import { Module } from '@nestjs/common';
import { ProductosController } from './productos.controller';
import { ProductosService } from './productos.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de productos (#83).
 *
 * **Sin entidad**: todo pasa por `sql/procedimientos/productos.sql`. El #82 puede agregarla si la
 * necesita para sus lecturas.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [ProductosController],
    providers: [ProductosService],
    exports: [ProductosService]
})
export class ProductosModule {}
