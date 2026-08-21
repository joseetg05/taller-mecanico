import { Module } from '@nestjs/common';
import { ServiciosController } from './servicios.controller';
import { ServiciosService } from './servicios.service';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

/**
 * Módulo de servicios (#79).
 *
 * **Sin entidad**: el módulo no lee ni escribe por repositorio —todo pasa por
 * `sql/procedimientos/servicios.sql`—, así que declarar una entidad que nadie usa sólo agregaría
 * metadatos que hay que mantener. El #78 puede agregarla si la necesita.
 */
@Module({
    imports: [BitacorasModule],
    controllers: [ServiciosController],
    providers: [ServiciosService],
    exports: [ServiciosService]
})
export class ServiciosModule {}
