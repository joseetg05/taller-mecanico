import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuracion } from './config/configuracion';
import { BaseDeDatosModule } from './config/base-de-datos.module';
import { HealthModule } from './health/health.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { RolesModule } from './modules/roles/roles.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [configuracion],
            envFilePath: ['.env.local', '.env']
        }),
        BaseDeDatosModule,
        HealthModule,
        UsuariosModule,
        RolesModule
    ]
})
export class AppModule {}
