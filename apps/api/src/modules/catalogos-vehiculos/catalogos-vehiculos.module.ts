import { Module } from '@nestjs/common';
import { CatalogosVehiculosController } from './catalogos-vehiculos.controller';
import { CatalogosVehiculosService } from './catalogos-vehiculos.service';

/**
 * Sin `TypeOrmModule.forFeature`: este módulo **no tiene entidades**. Los cinco catálogos se
 * leen y escriben sólo por procedimiento, y el ORM no necesita metadata de tablas que nunca
 * consulta.
 */
@Module({
    controllers: [CatalogosVehiculosController],
    providers: [CatalogosVehiculosService],
    exports: [CatalogosVehiculosService]
})
export class CatalogosVehiculosModule {}
