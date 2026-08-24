import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PuestosEmpleadosController } from './puestos-empleados.controller';
import { PuestosEmpleadosService } from './puestos-empleados.service';
import { PuestoEmpleado } from './puestos-empleados.entity';

@Module({
	imports: [TypeOrmModule.forFeature([PuestoEmpleado])],
	controllers: [PuestosEmpleadosController],
	providers: [PuestosEmpleadosService],
	exports: [PuestosEmpleadosService]
})
export class PuestosEmpleadosModule {}
