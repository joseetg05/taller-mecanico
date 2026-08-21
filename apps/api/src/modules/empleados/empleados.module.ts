import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmpleadosController } from './empleados.controller';
import { EmpleadosService } from './empleados.service';
import { Empleado } from './empleado.entity';
import { BitacorasModule } from '../bitacoras/bitacoras.module';

@Module({
    /*
     * La entidad queda registrada aunque el módulo **ya no escriba ni lea por repositorio** (#73): otros
     * módulos la usan en sus relaciones —`Usuarios.empleado`—, y quitarla del `forFeature` rompería esos
     * metadatos.
     */
    imports: [TypeOrmModule.forFeature([Empleado]), BitacorasModule],
    controllers: [EmpleadosController],
    providers: [EmpleadosService],
    exports: [EmpleadosService]
})
export class EmpleadosModule {}
