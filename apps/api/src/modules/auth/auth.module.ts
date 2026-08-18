import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PermisosDeUsuarioService } from './permisos-de-usuario.service';
import { SesionesService } from './sesiones.service';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { RolesModule } from '../roles/roles.module';

/**
 * Global porque el guard de autorización se registra a nivel de aplicación
 * (`APP_GUARD` en `AppModule`) y necesita el almacén de sesiones y el resolutor de
 * permisos sin que cada módulo de dominio importe éste.
 */
@Global()
@Module({
    imports: [UsuariosModule, RolesModule],
    controllers: [AuthController],
    providers: [AuthService, SesionesService, PermisosDeUsuarioService],
    exports: [SesionesService, PermisosDeUsuarioService]
})
export class AuthModule {}
