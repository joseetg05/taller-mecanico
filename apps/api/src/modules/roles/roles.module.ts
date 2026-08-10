import { Module } from '@nestjs/common';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';

// TODO (#10): importar TypeOrmModule.forFeature([Rol]) al crear la entidad.
@Module({
    controllers: [RolesController],
    providers: [RolesService],
    exports: [RolesService]
})
export class RolesModule {}
