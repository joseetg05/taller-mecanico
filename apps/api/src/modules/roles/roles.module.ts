import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { Rol } from './rol.entity';
import { Permiso } from '../permisos/permiso.entity';
import { Usuario } from '../usuarios/usuario.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Rol, Permiso, Usuario])],
    controllers: [RolesController],
    providers: [RolesService],
    exports: [RolesService]
})
export class RolesModule {}
