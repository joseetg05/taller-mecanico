import { Rol, Usuario } from '@/types';
import { pedir } from './cliente';

/** Respuesta de `POST /auth/login` y de `GET /auth/sesion`. */
export interface SesionApi {
    usuario: Usuario;
    rol: Rol;
    /** Permisos efectivos que resolvió el servidor; son los que valida el guard. */
    permisos: string[];
}

/**
 * La API valida las credenciales contra el hash bcrypt y abre la sesión del lado del
 * servidor: la cookie `httpOnly` la maneja el navegador y el front nunca la ve.
 */
export const authApi = {
    login: (usuario: string, contrasenia: string) => pedir<SesionApi>('/auth/login', { method: 'POST', body: JSON.stringify({ usuario, contrasenia }) }),

    logout: () => pedir<void>('/auth/logout', { method: 'POST' }, { redirigirEn401: false }),

    /** `null` cuando no hay sesión: un 401 acá es la respuesta esperada, no un error. */
    sesion: () => pedir<SesionApi>('/auth/sesion', {}, { redirigirEn401: false }).catch(() => null)
};
