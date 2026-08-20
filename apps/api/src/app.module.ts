import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { configuracion } from './config/configuracion';
import { BaseDeDatosModule } from './config/base-de-datos.module';
import { SemillaService } from './config/semilla.service';
import { HealthModule } from './health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { PermisosGuard } from './modules/auth/permisos.guard';
import { BitacorasModule } from './modules/bitacoras/bitacoras.module';
import { EmpleadosModule } from './modules/empleados/empleados.module';
import { PermisosModule } from './modules/permisos/permisos.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { Empleado } from './modules/empleados/empleado.entity';
import { Permiso } from './modules/permisos/permiso.entity';
import { Rol } from './modules/roles/rol.entity';
import { Usuario } from './modules/usuarios/usuario.entity';

@Module({
    // El guard es GLOBAL: un endpoint sin `@RequierePermiso` queda cerrado (exige
    // sesión), nunca abierto. Sólo la lista blanca del guard pasa sin sesión.
    providers: [SemillaService, { provide: APP_GUARD, useClass: PermisosGuard }],
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            load: [configuracion],
            envFilePath: ['.env.local', '.env']
        }),
        BaseDeDatosModule,
        BitacorasModule,
        HealthModule,
        EmpleadosModule,
        UsuariosModule,
        RolesModule,
        PermisosModule,
        AuthModule,
        TypeOrmModule.forFeature([Rol, Empleado, Permiso, Usuario])
    ]
})
export class AppModule {}
