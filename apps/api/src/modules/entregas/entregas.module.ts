import { Module } from '@nestjs/common';
import { EntregasController } from './entregas.controller';
import { EntregasService } from './entregas.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de entregas (#76).
 *
 * **Sin `TypeOrmModule.forFeature`**: no hay entidad `EntregaVehiculo` porque el módulo no lee ni
 * escribe por repositorio —todo pasa por `sql/procedimientos/entregas.sql`—, y declarar una entidad que
 * nadie usa sólo agregaría metadatos que hay que mantener.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [EntregasController],
    providers: [EntregasService],
    /* Lo exporta porque el #77 —autorizar la entrega con pendientes— consume este servicio. */
    exports: [EntregasService]
})
export class EntregasModule {}
