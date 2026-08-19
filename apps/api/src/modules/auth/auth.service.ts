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
    /**
     * Todos los roles del usuario (RF-009, issue #24), con sus permisos. Es una lista
     * incluso cuando tiene uno solo: el front ya no razona con un rol propio.
     *
     * Para decidir qué puede hacer, lo que vale es `permisos` — la unión que resolvió
     * el servidor. `roles` es para mostrar.
     */
    roles: RolRespuesta[];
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

        const roles = await this.rolesDelUsuario((usuario.roles ?? []).map((rol) => rol.id));

        // Los mismos permisos que va a validar el guard, resueltos por el SP: si acá se
        // devolvieran los permisos de los roles podrían incluirse permisos desactivados
        // y el front mostraría opciones que la API rechaza. El SP ya devuelve la unión
        // de todos los roles activos (criterio 3 de la #24).
        const permisos = await this.permisosDeUsuario.listar(usuario.id);

        if (permisos.length === 0) {
            throw new UnauthorizedException('Los roles asignados no tienen permisos habilitados. Contactá a un administrador.');
        }

        await this.usuariosService.registrarAcceso(usuario.id);

        return {
            identificador: this.sesiones.abrir(usuario.id),
            // El hash nunca sale del servidor: la respuesta se arma con el mapeo público.
            sesion: { usuario: this.usuariosService.aRespuestaPublica(usuario), roles, permisos }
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
        const roles = await this.rolesDelUsuario(usuario.roles.map((rol) => rol.id));

        return { usuario, roles, permisos };
    }

    cerrar(identificador: string | undefined): void {
        this.sesiones.cerrar(identificador);
    }

    /**
     * Los roles activos del usuario. Un rol desactivado no se devuelve — tampoco aporta
     * permisos, porque `sp_Permisos_ListarPorUsuario` filtra por `Roles.Estado`.
     *
     * Quedarse sin ningún rol activo deja al usuario sin sesión, no con permisos viejos.
     * Con varios roles alcanza que uno siga activo (criterio 3 de la #24).
     */
    private async rolesDelUsuario(rolesIds: number[]): Promise<RolRespuesta[]> {
        const encontrados = await Promise.all(rolesIds.map((rolId) => this.rolesService.obtener(rolId).catch(() => null)));
        const activos = encontrados.filter((rol): rol is RolRespuesta => Boolean(rol?.activo));

        if (activos.length === 0) {
            throw new UnauthorizedException('Los roles asignados no están disponibles. Contactá a un administrador.');
        }

        return activos;
    }
}
