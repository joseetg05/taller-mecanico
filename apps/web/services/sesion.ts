import { Rol, Usuario } from '@/types';
import { ErrorDeNegocio } from './contratos';
import { rolesService, usaApi, usuariosService } from './index';
import { authApi } from './api/authApi';

/**
 * Sesión del usuario logueado. Dos modos bien separados:
 *
 * - **API** (`NEXT_PUBLIC_API_URL` definida): la sesión vive en el servidor y viaja en
 *   una cookie `httpOnly` que el front no puede leer (issue #25). Quién es el usuario y
 *   qué permisos tiene lo responde `GET /auth/sesion` en cada carga; `localStorage` no
 *   se usa para nada.
 * - **Mock**: sin API no hay servidor que recuerde nada, así que la sesión sigue siendo
 *   un `{ usuarioId }` en `localStorage` y la contraseña se compara en texto plano.
 */

export const CLAVE_SESION = 'taller.sesion';

export interface Sesion {
    usuarioId: number;
}

/** Usuario y rol vigentes. En modo API el rol trae los permisos que valida el servidor. */
export interface SesionResuelta {
    usuario: Usuario;
    rol: Rol | null;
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

/** Sólo limpia el rastro local; contra la API la sesión la cierra el servidor. */
export function olvidarSesionLocal(): void {
    if (hayNavegador()) {
        window.localStorage.removeItem(CLAVE_SESION);
    }
}

export async function cerrarSesion(): Promise<void> {
    if (usaApi) {
        await authApi.logout().catch(() => undefined);
        return;
    }

    olvidarSesionLocal();
}

/**
 * Valida las credenciales y deja la sesión abierta.
 * Los mensajes de error no distinguen usuario inexistente de contraseña incorrecta,
 * para no confirmar qué usuarios existen.
 */
export async function iniciarSesion(nombreUsuario: string, contrasenia: string): Promise<SesionResuelta> {
    // Contra la API la contraseña está hasheada: la validación es del servidor, que
    // además responde con la cookie de sesión.
    if (usaApi) {
        const { usuario, rol, permisos } = await authApi.login(nombreUsuario.trim(), contrasenia);

        return { usuario, rol: { ...rol, permisos } };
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
 * Sesión vigente, o `null` si ya no vale.
 *
 * Contra la API es una sola llamada y la verdad la tiene el servidor: si desactivaron
 * al usuario o a su rol, responde 401 y acá se traduce a `null`. En el mock se
 * revalida contra `localStorage`, que es todo lo que hay.
 */
export async function sesionActual(): Promise<SesionResuelta | null> {
    if (usaApi) {
        const sesion = await authApi.sesion();

        return sesion ? { usuario: sesion.usuario, rol: { ...sesion.rol, permisos: sesion.permisos } } : null;
    }

    const guardada = sesionGuardada();

    if (!guardada) {
        return null;
    }

    const usuario = await usuariosService.obtener(guardada.usuarioId);

    if (!usuario || !usuario.activo) {
        olvidarSesionLocal();
        return null;
    }

    const rol = await rolesService.obtener(usuario.rolId);

    // Un rol desactivado deja al usuario sin permisos, no con los permisos viejos.
    return { usuario, rol: rol?.activo ? rol : null };
}
