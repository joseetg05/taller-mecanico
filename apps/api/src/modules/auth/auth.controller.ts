import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { borrarCookieDeSesion, escribirCookieDeSesion, leerCookieDeSesion } from './cookie-de-sesion';
import { LoginDto } from './dto/login.dto';
import { UsuarioActual, UsuarioDeLaPeticion } from './usuario-actual.decorator';

/**
 * `POST /auth/login` está en la lista blanca del guard global; `logout` y `sesion` no:
 * las dos exigen sesión válida, sin pedir además ningún permiso del catálogo.
 */
@Controller('auth')
export class AuthController {
    private readonly cookieSegura: boolean;

    constructor(
        private readonly authService: AuthService,
        config: ConfigService
    ) {
        this.cookieSegura = config.getOrThrow<boolean>('cookieSegura');
    }

    @Post('login')
    @HttpCode(HttpStatus.OK)
    async login(@Body() datos: LoginDto, @Res({ passthrough: true }) respuesta: Response) {
        const { identificador, sesion } = await this.authService.login(datos);

        escribirCookieDeSesion(respuesta, identificador, this.cookieSegura);

        return sesion;
    }

    /** Invalida la sesión del servidor y borra la cookie (issue #27, SEG-02). */
    @Post('logout')
    @HttpCode(HttpStatus.NO_CONTENT)
    logout(@Req() peticion: Request, @Res({ passthrough: true }) respuesta: Response): void {
        this.authService.cerrar(leerCookieDeSesion(peticion));
        borrarCookieDeSesion(respuesta, this.cookieSegura);
    }

    /** Usuario y permisos vigentes. Es lo que el front consulta en vez de `localStorage`. */
    @Get('sesion')
    sesion(@UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.authService.sesionActual(actual.usuarioId, actual.permisos);
    }
}
