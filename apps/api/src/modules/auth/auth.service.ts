import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UsuariosService, UsuarioRespuesta } from '../usuarios/usuarios.service';
import { RolesService, RolRespuesta } from '../roles/roles.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
    constructor(
        private readonly usuariosService: UsuariosService,
        private readonly rolesService: RolesService
    ) {}

    /**
     * Valida credenciales y devuelve el usuario con su rol.
     *
     * Todavía sin JWT: la sesión la sigue manejando el front. Cuando se agregue,
     * este método pasa a emitir el token y la respuesta suma un campo (issue #25).
     */
    async login({ usuario: nombreUsuario, contrasenia }: LoginDto): Promise<{ usuario: UsuarioRespuesta; rol: RolRespuesta }> {
        const usuario = await this.usuariosService.buscarPorNombreConContrasenia(nombreUsuario);

        // Mismo mensaje para usuario inexistente y contraseña incorrecta: no se
        // confirma qué usuarios existen.
        if (!usuario || !(await bcrypt.compare(contrasenia, usuario.contrasenia))) {
            throw new UnauthorizedException('Usuario o contraseña incorrectos.');
        }

        if (!usuario.activo) {
            throw new UnauthorizedException('El usuario está inactivo. Contactá a un administrador.');
        }

        const rolAsignado = usuario.roles?.[0];
        const rol = rolAsignado ? await this.rolesService.obtener(rolAsignado.id).catch(() => null) : null;

        if (!rol || !rol.activo) {
            throw new UnauthorizedException('El rol asignado no está disponible. Contactá a un administrador.');
        }

        await this.usuariosService.registrarAcceso(usuario.id);

        // El hash nunca sale del servidor: la respuesta se arma con el mapeo público.
        return { usuario: this.usuariosService.aRespuestaPublica(usuario), rol };
    }
}
