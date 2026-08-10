import { Rol, Usuario } from '@/types';
import { ErrorDeNegocio } from './contratos';
import { rolesService, usaApi, usuariosService } from './index';
import { authApi } from './api/authApi';

/**
 * Sesión del usuario logueado.
 *
 * Mock: la contraseña se compara en texto plano porque así está el almacenamiento
 * temporal. Cuando exista la API, `iniciarSesion()` pasa a hacer POST /auth/login y
 * a guardar el token; el resto del código (contexto, guardas, menú) no se toca.
 */

export const CLAVE_SESION = 'taller.sesion';

export interface Sesion {
    usuarioId: number;
}

const hayNavegador = () => typeof window !== 'undefined';

export function sesionGuardada(): Sesion | null {
    if (!hayNavegador()) {
        return null;
    }

    const crudo = window.localStorage.getItem(CLAVE_SESION);

    if (!crudo) {
        return null;
    }

    try {
        const sesion = JSON.parse(crudo);
        return typeof sesion?.usuarioId === 'number' ? sesion : null;
    } catch {
        return null;
    }
}

export function guardarSesion(usuarioId: number): void {
    if (hayNavegador()) {
        window.localStorage.setItem(CLAVE_SESION, JSON.stringify({ usuarioId }));
    }
}

export function cerrarSesion(): void {
    if (hayNavegador()) {
        window.localStorage.removeItem(CLAVE_SESION);
    }
}

/**
 * Valida las credenciales y deja la sesión abierta.
 * Los mensajes de error no distinguen usuario inexistente de contraseña incorrecta,
 * para no confirmar qué usuarios existen.
 */
export async function iniciarSesion(nombreUsuario: string, contrasenia: string): Promise<{ usuario: Usuario; rol: Rol }> {
    // Contra la API la contraseña está hasheada: la validación es del servidor.
    if (usaApi) {
        const { usuario, rol } = await authApi.login(nombreUsuario.trim(), contrasenia);
        guardarSesion(usuario.id);

        return { usuario, rol };
    }

    const usuarios = await usuariosService.listar();
    const usuario = usuarios.find((item) => item.usuario.trim().toLowerCase() === nombreUsuario.trim().toLowerCase());

    if (!usuario || usuario.contrasenia !== contrasenia) {
        throw new ErrorDeNegocio('Usuario o contraseña incorrectos.');
    }

    if (!usuario.activo) {
        throw new ErrorDeNegocio('El usuario está inactivo. Contactá a un administrador.');
    }

    const rol = await rolesService.obtener(usuario.rolId);

    if (!rol || !rol.activo) {
        throw new ErrorDeNegocio('El rol asignado no está disponible. Contactá a un administrador.');
    }

    guardarSesion(usuario.id);

    return { usuario, rol };
}

/**
 * Usuario de la sesión, revalidado contra el almacenamiento: si lo desactivaron o
 * eliminaron mientras tenía la sesión abierta, se cierra sola.
 */
export async function usuarioDeLaSesion(): Promise<Usuario | null> {
    const sesion = sesionGuardada();

    if (!sesion) {
        return null;
    }

    const usuario = await usuariosService.obtener(sesion.usuarioId);

    if (!usuario || !usuario.activo) {
        cerrarSesion();
        return null;
    }

    return usuario;
}

export async function rolDeLaSesion(): Promise<Rol | null> {
    const usuario = await usuarioDeLaSesion();

    if (!usuario) {
        return null;
    }

    const rol = await rolesService.obtener(usuario.rolId);

    // Un rol desactivado deja al usuario sin permisos, no con los permisos viejos.
    return rol?.activo ? rol : null;
}
