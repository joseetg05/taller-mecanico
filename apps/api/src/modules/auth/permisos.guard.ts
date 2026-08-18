import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Response } from 'express';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { borrarCookieDeSesion, leerCookieDeSesion } from './cookie-de-sesion';
import { PermisosDeUsuarioService } from './permisos-de-usuario.service';
import { CLAVE_PERMISO_REQUERIDO } from './requiere-permiso.decorator';
import { SesionesService } from './sesiones.service';
import { PeticionAutenticada } from './usuario-actual.decorator';

/**
 * Rutas abiertas, sin sesión. Es una lista blanca explícita y corta a propósito
 * (criterio 1): sin el login no se puede entrar, y `health` es el chequeo de vida.
 *
 * Las rutas se comparan ya sin el prefijo de la API (`/api`).
 */
const RUTAS_PUBLICAS = ['/auth/login', '/health'];

/**
 * Guard GLOBAL de autorización (issue #25).
 *
 * Es global y no opt-in a propósito: si mañana alguien agrega un endpoint y se olvida
 * del decorador, el endpoint queda **cerrado** (exige sesión) en vez de abierto, que es
 * exactamente el agujero que este tiquete viene a cerrar.
 *
 * Orden de decisión:
 *   1. ruta en la lista blanca            -> pasa
 *   2. sin cookie o sesión desconocida    -> 401 'No autenticado.'
 *   3. sin permisos efectivos en la base  -> 401 y se cierra la sesión (criterio 5:
 *      el usuario o su rol fueron desactivados mientras la sesión estaba abierta)
 *   4. endpoint sin `@RequierePermiso`    -> pasa (basta con estar autenticado)
 *   5. permiso no otorgado                -> bitácora + 403
 *
 * Los permisos NO se guardan en la sesión: se leen del SP en cada petición.
 */
@Injectable()
export class PermisosGuard implements CanActivate {
    private readonly prefijo: string;
    private readonly cookieSegura: boolean;

    constructor(
        private readonly reflector: Reflector,
        private readonly sesiones: SesionesService,
        private readonly permisosDeUsuario: PermisosDeUsuarioService,
        private readonly bitacoras: BitacorasService,
        config: ConfigService
    ) {
        this.prefijo = `/${config.getOrThrow<string>('prefijoApi')}`;
        this.cookieSegura = config.getOrThrow<boolean>('cookieSegura');
    }

    async canActivate(contexto: ExecutionContext): Promise<boolean> {
        const http = contexto.switchToHttp();
        const peticion = http.getRequest<PeticionAutenticada>();
        const respuesta = http.getResponse<Response>();

        if (RUTAS_PUBLICAS.includes(this.rutaSinPrefijo(peticion.path))) {
            return true;
        }

        const identificador = leerCookieDeSesion(peticion);
        const usuarioId = this.sesiones.usuarioDe(identificador);

        if (!usuarioId) {
            borrarCookieDeSesion(respuesta, this.cookieSegura);
            throw new UnauthorizedException('No autenticado.');
        }

        const permisos = await this.permisosDeUsuario.listar(usuarioId);

        // Sin permisos efectivos el usuario o su rol están desactivados: la sesión muere acá.
        if (permisos.length === 0) {
            this.sesiones.cerrar(identificador);
            borrarCookieDeSesion(respuesta, this.cookieSegura);
            throw new UnauthorizedException('No autenticado.');
        }

        peticion.usuarioAutenticado = { usuarioId, permisos };

        const requerido = this.reflector.getAllAndOverride<string | undefined>(CLAVE_PERMISO_REQUERIDO, [contexto.getHandler(), contexto.getClass()]);

        if (!requerido || permisos.includes(requerido)) {
            return true;
        }

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp: this.direccionIp(peticion),
            modulo: requerido.split('/')[0] ?? null,
            accion: 'Acceso denegado',
            descripcion: `Intento sin el permiso "${requerido}" sobre ${peticion.method} ${peticion.originalUrl}.`
        });

        throw new ForbiddenException('No tiene permiso para realizar esta acción.');
    }

    /** `/api/usuarios/2` -> `/usuarios/2`. */
    private rutaSinPrefijo(ruta: string): string {
        const sinPrefijo = ruta.startsWith(this.prefijo) ? ruta.slice(this.prefijo.length) : ruta;

        // Ignora la barra final para que `/api/health/` no esquive la lista blanca.
        return sinPrefijo.length > 1 && sinPrefijo.endsWith('/') ? sinPrefijo.slice(0, -1) : sinPrefijo;
    }

    /** `DireccionIP` es VARCHAR(45): entra una IPv6 completa y se recorta por las dudas. */
    private direccionIp(peticion: PeticionAutenticada): string | null {
        return (peticion.ip ?? peticion.socket?.remoteAddress ?? '').slice(0, 45) || null;
    }
}
