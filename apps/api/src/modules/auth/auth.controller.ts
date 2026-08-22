import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { direccionIpDe } from '../../common/direccion-ip';
import { AuthService } from './auth.service';
import { borrarCookieDeSesion, escribirCookieDeSesion, leerCookieDeSesion } from './cookie-de-sesion';
import { CambiarContraseniaDto } from './dto/cambiar-contrasenia.dto';
import { LoginDto } from './dto/login.dto';
import { UsuarioActual, UsuarioDeLaPeticion } from './usuario-actual.decorator';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

/**
 * `POST /auth/login` está en la lista blanca del guard global; `logout`, `sesion` y
 * `contrasenia` no: las tres exigen sesión válida, sin pedir además ningún permiso del
 * catálogo.
 */
@ApiTags('Sesión')
@Controller('auth')
export class AuthController {
    private readonly cookieSegura: boolean;

    constructor(
        private readonly authService: AuthService,
        config: ConfigService
    ) {
        this.cookieSegura = config.getOrThrow<boolean>('cookieSegura');
    }

    @ApiOperation({ summary: 'Iniciar sesión', description: 'Valida las credenciales contra el hash bcrypt, abre la sesión del lado del servidor y deja la cookie httpOnly. Devuelve el usuario, sus roles activos y la unión de sus permisos. Responde 401 con el mismo texto para credenciales incorrectas, cuenta inactiva o bloqueada por intentos fallidos.' })
    @Post('login')
    @HttpCode(HttpStatus.OK)
    async login(@Body() datos: LoginDto, @Req() peticion: Request, @Res({ passthrough: true }) respuesta: Response) {
        const { identificador, sesion } = await this.authService.login(datos, direccionIpDe(peticion));

        escribirCookieDeSesion(respuesta, identificador, this.cookieSegura);

        return sesion;
    }

    /**
     * Invalida la sesión del servidor, borra la cookie y audita la salida (issue #27,
     * SEG-02, AUD-01).
     *
     * `logout` exige sesión válida, así que el guard ya dejó al usuario en la petición:
     * `@UsuarioActual()` viene definido y se lee **antes** de destruir la sesión, o la
     * bitácora se quedaría sin `UsuarioID`. Sin cookie o con la sesión ya cerrada el
     * guard responde 401 y esto no se ejecuta — para el front eso no es un fallo.
     */
    @ApiOperation({ summary: 'Cerrar la sesión', description: 'Invalida la sesión en el servidor, borra la cookie y audita la salida. Sin cookie válida responde 401, y para el cliente eso no es un fallo.' })
    @Post('logout')
    @HttpCode(HttpStatus.NO_CONTENT)
    async logout(@UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request, @Res({ passthrough: true }) respuesta: Response): Promise<void> {
        await this.authService.cerrar(leerCookieDeSesion(peticion), actual.usuarioId, direccionIpDe(peticion));
        borrarCookieDeSesion(respuesta, this.cookieSegura);
    }

    /**
     * Cambio de la contraseña propia (issue #28, SEG-03).
     *
     * **Sin `@RequierePermiso`**: el guard global ya exige sesión válida y eso es
     * exactamente lo que necesita el autoservicio. Ninguno de los permisos de
     * `usuarios/*` debe ser requisito para cambiar la contraseña propia; cambiar la de
     * otro es la #29 y sí va con permiso.
     */
    @ApiOperation({ summary: 'Cambiar la contraseña propia', description: 'Autoservicio: exige sesión pero ningún permiso del catálogo. La contraseña actual incorrecta responde 400 y no 401, para que el cliente no confunda el error con una sesión caída.' })
    @Post('contrasenia')
    @HttpCode(HttpStatus.NO_CONTENT)
    async cambiarContrasenia(@Body() datos: CambiarContraseniaDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request): Promise<void> {
        await this.authService.cambiarContrasenia(actual.usuarioId, datos, leerCookieDeSesion(peticion), direccionIpDe(peticion));
    }

    /** Usuario y permisos vigentes. Es lo que el front consulta en vez de `localStorage`. */
    @ApiOperation({ summary: 'Consultar la sesión vigente', description: 'Devuelve el usuario, sus roles y sus permisos resueltos en este momento. Un 401 acá significa que no hay sesión, no que haya un error.' })
    @Get('sesion')
    sesion(@UsuarioActual() actual: UsuarioDeLaPeticion) {
        return this.authService.sesionActual(actual.usuarioId, actual.permisos);
    }
}
