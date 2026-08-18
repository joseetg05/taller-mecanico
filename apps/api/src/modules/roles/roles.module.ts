import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { Rol } from './rol.entity';
import { Permiso } from '../permisos/permiso.entity';

@Module({
    imports: [TypeOrmModule.forFeature([Rol, Permiso])],
    controllers: [RolesController],
    providers: [RolesService],
    exports: [RolesService]
})
export class RolesModule {}
