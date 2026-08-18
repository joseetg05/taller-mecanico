import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UsuariosService, UsuarioRespuesta } from '../usuarios/usuarios.service';
import { RolesService, RolRespuesta } from '../roles/roles.service';
import { LoginDto } from './dto/login.dto';
import { PermisosDeUsuarioService } from './permisos-de-usuario.service';
import { SesionesService } from './sesiones.service';

/** Lo que devuelven tanto el login como `GET /auth/sesion`. */
export interface SesionRespuesta {
    usuario: UsuarioRespuesta;
    rol: RolRespuesta;
    /** Permisos efectivos resueltos en el servidor. El cliente no los envía nunca. */
    permisos: string[];
}

@Injectable()
export class AuthService {
    constructor(
        private readonly usuariosService: UsuariosService,
        private readonly rolesService: RolesService,
        private readonly sesiones: SesionesService,
        private readonly permisosDeUsuario: PermisosDeUsuarioService
    ) {}

    /**
     * Valida credenciales, abre la sesión del lado del servidor y devuelve su
     * identificador junto con el usuario. El identificador viaja al navegador en una
     * cookie `httpOnly`, no en el cuerpo: ningún script del front lo ve (issue #25).
     */
    async login({ usuario: nombreUsuario, contrasenia }: LoginDto): Promise<{ identificador: string; sesion: SesionRespuesta }> {
        const usuario = await this.usuariosService.buscarPorNombreConContrasenia(nombreUsuario);

        // Mismo mensaje para usuario inexistente y contraseña incorrecta: no se
        // confirma qué usuarios existen.
        if (!usuario || !(await bcrypt.compare(contrasenia, usuario.contrasenia))) {
            throw new UnauthorizedException('Usuario o contraseña incorrectos.');
        }

        if (!usuario.activo) {
            throw new UnauthorizedException('El usuario está inactivo. Contactá a un administrador.');
        }

        const rol = await this.rolDelUsuario(usuario.roles?.[0]?.id ?? null);

        // Los mismos permisos que va a validar el guard, resueltos por el SP: si acá se
        // devolviera `rol.permisos` podrían incluirse permisos desactivados y el front
        // mostraría opciones que la API rechaza.
        const permisos = await this.permisosDeUsuario.listar(usuario.id);

        if (permisos.length === 0) {
            throw new UnauthorizedException('El rol asignado no tiene permisos habilitados. Contactá a un administrador.');
        }

        await this.usuariosService.registrarAcceso(usuario.id);

        return {
            identificador: this.sesiones.abrir(usuario.id),
            // El hash nunca sale del servidor: la respuesta se arma con el mapeo público.
            sesion: { usuario: this.usuariosService.aRespuestaPublica(usuario), rol, permisos }
        };
    }

    /**
     * Estado actual de la sesión. Reemplaza al `localStorage` del front: el usuario y
     * sus permisos los dice el servidor, no el cliente.
     *
     * `permisos` llega ya resuelto por el guard con `sp_Permisos_ListarPorUsuario`, así
     * que no se vuelve a consultar y no hay forma de que difiera de lo que se valida.
     */
    async sesionActual(usuarioId: number, permisos: string[]): Promise<SesionRespuesta> {
        const usuario = await this.usuariosService.obtener(usuarioId);
        const rol = await this.rolDelUsuario(usuario.rolId);

        return { usuario, rol, permisos };
    }

    cerrar(identificador: string | undefined): void {
        this.sesiones.cerrar(identificador);
    }

    /** Un rol inexistente o desactivado deja al usuario sin sesión, no con permisos viejos. */
    private async rolDelUsuario(rolId: number | null): Promise<RolRespuesta> {
        const rol = rolId ? await this.rolesService.obtener(rolId).catch(() => null) : null;

        if (!rol || !rol.activo) {
            throw new UnauthorizedException('El rol asignado no está disponible. Contactá a un administrador.');
        }

        return rol;
    }
}
