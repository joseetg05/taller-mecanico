import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';
import { Usuario } from './usuario.entity';
import { Empleado } from '../empleados/empleado.entity';
import { Rol } from '../roles/rol.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Usuario, Rol, Empleado])],
    controllers: [UsuariosController],
    providers: [UsuariosService],
    exports: [UsuariosService]
})
export class UsuariosModule {}
