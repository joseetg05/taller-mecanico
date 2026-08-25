import { Module } from '@nestjs/common';
import { CategoriasServiciosController } from './categorias-servicios.controller';
import { CategoriasServiciosService } from './categorias-servicios.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de categorías de servicios.
 *
 * **Sin entidad**: todo pasa por procedimientos almacenados.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [CategoriasServiciosController],
    providers: [CategoriasServiciosService],
    exports: [CategoriasServiciosService],
})
export class CategoriasServiciosModule {}
