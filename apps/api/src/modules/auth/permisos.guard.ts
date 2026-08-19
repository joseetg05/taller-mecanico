import { CanActivate, ConflictException, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Response } from 'express';
import { direccionIpDe } from '../../common/direccion-ip';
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
 * Lo único que se puede hacer con una contraseña temporal sin cambiar (criterio 3 de
 * la #29): ver quién soy, definir la nueva y salir.
 *
 * Sin esta lista el criterio se cumpliría sólo de apariencia: el front mostraría el
 * diálogo obligatorio y un `curl` con la cookie llegaría igual a todos los datos.
 * Cerrar sesión queda SIEMPRE disponible: encerrar a alguien sin puerta es peor que
 * el problema que esto resuelve.
 */
const RUTAS_CON_CONTRASENIA_TEMPORAL = ['/auth/sesion', '/auth/contrasenia', '/auth/logout'];

/** Criterio 3 de la #29. El front lo muestra tal cual si algo se le escapa. */
const MENSAJE_CONTRASENIA_TEMPORAL = 'Debe definir una contraseña nueva antes de continuar.';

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
 *   4. contraseña temporal sin cambiar    -> 409 salvo en las rutas que dejan salir
 *      del paso (criterio 3 de la #29)
 *   5. endpoint sin `@RequierePermiso`    -> pasa (basta con estar autenticado)
 *   6. permiso no otorgado                -> bitácora + 403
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

        const ruta = this.rutaSinPrefijo(peticion.path);

        if (RUTAS_PUBLICAS.includes(ruta)) {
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

        /*
         * Contraseña temporal sin cambiar (criterio 3 de la #29): la sesión es válida
         * y los permisos están, pero no alcanzan para nada hasta definir la nueva.
         *
         * Es un 409 y no un 403: no es falta de permiso —volver a pedirlo no cambiaría
         * nada—, es un estado de la cuenta que el usuario mismo puede resolver. Y no un
         * 401, que el cliente lee como "se perdió la sesión" y lo sacaría al login,
         * justo donde volvería a entrar con la temporal.
         */
        if (!RUTAS_CON_CONTRASENIA_TEMPORAL.includes(ruta) && (await this.bitacoras.debeCambiarContrasenia(usuarioId))) {
            throw new ConflictException(MENSAJE_CONTRASENIA_TEMPORAL);
        }

        const requerido = this.reflector.getAllAndOverride<string | undefined>(CLAVE_PERMISO_REQUERIDO, [contexto.getHandler(), contexto.getClass()]);

        if (!requerido || permisos.includes(requerido)) {
            return true;
        }

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp: direccionIpDe(peticion),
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
}
