import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VehiculosController } from './vehiculos.controller';
import { VehiculosService } from './vehiculos.service';
import { Vehiculo } from './vehiculo.entity';

/**
 * La entidad se registra para que TypeORM tenga la metadata de la tabla, no para
 * consultarla: todo pasa por `sql/procedimientos/vehiculos.sql`.
 */
@Module({
    imports: [TypeOrmModule.forFeature([Vehiculo])],
    controllers: [VehiculosController],
    providers: [VehiculosService],
    exports: [VehiculosService]
})
export class VehiculosModule {}
