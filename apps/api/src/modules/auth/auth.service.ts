import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UsuariosService } from '../usuarios/usuarios.service';
import { RolesService } from '../roles/roles.service';
import { Rol } from '../roles/rol.entity';
import { Usuario } from '../usuarios/usuario.entity';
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
     * este método pasa a emitir el token y la respuesta suma un campo.
     */
    async login({ usuario: nombreUsuario, contrasenia }: LoginDto): Promise<{ usuario: Usuario; rol: Rol }> {
        const usuario = await this.usuariosService.buscarPorNombreConContrasenia(nombreUsuario);

        // Mismo mensaje para usuario inexistente y contraseña incorrecta: no se
        // confirma qué usuarios existen.
        if (!usuario || !(await bcrypt.compare(contrasenia, usuario.contrasenia))) {
            throw new UnauthorizedException('Usuario o contraseña incorrectos.');
        }

        if (!usuario.activo) {
            throw new UnauthorizedException('El usuario está inactivo. Contactá a un administrador.');
        }

        const rol = await this.rolesService.obtener(usuario.rolId).catch(() => null);

        if (!rol || !rol.activo) {
            throw new UnauthorizedException('El rol asignado no está disponible. Contactá a un administrador.');
        }

        // El hash no vuelve al cliente.
        const { contrasenia: _hash, ...usuarioSinContrasenia } = usuario;

        return { usuario: usuarioSinContrasenia as Usuario, rol };
    }
}
