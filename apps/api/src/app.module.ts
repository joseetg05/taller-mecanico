import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuracion } from './config/configuracion';
import { BaseDeDatosModule } from './config/base-de-datos.module';
import { HealthModule } from './health/health.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { RolesModule } from './modules/roles/roles.module';
import { AuthModule } from './modules/auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Rol } from './modules/roles/rol.entity';
import { Usuario } from './modules/usuarios/usuario.entity';
import { SemillaService } from './config/semilla.service';

@Module({
    providers: [SemillaService],
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [configuracion],
            envFilePath: ['.env.local', '.env']
        }),
        BaseDeDatosModule,
        HealthModule,
        UsuariosModule,
        RolesModule,
        AuthModule,
        TypeOrmModule.forFeature([Rol, Usuario])
    ]
})
export class AppModule {}
