import { Rol, Usuario } from '@/types';
import { ErrorHttp, pedir } from './cliente';

/** Respuesta de `POST /auth/login` y de `GET /auth/sesion`. */
export interface SesionApi {
    usuario: Usuario;
    /** Todos los roles activos del usuario (RF-009, issue #24), con sus permisos. */
    roles: Rol[];
    /** Unión de los permisos de esos roles, resuelta por el servidor; los que valida el guard. */
    permisos: string[];
    /** `true` mientras la contraseña vigente sea una temporal sin cambiar (#29). */
    debeCambiarContrasenia: boolean;
}

/**
 * La API valida las credenciales contra el hash bcrypt y abre la sesión del lado del
 * servidor: la cookie `httpOnly` la maneja el navegador y el front nunca la ve.
 */
export const authApi = {
    /*
     * `redirigirEn401: false`: acá el 401 es la respuesta normal a un ingreso rechazado
     * —credenciales incorrectas, cuenta inactiva, cuenta bloqueada (#30)— y lo que hay
     * que hacer con él es mostrar su mensaje, no mandar al usuario al login. Hoy no
     * redirige igual porque `alPerderLaSesion()` corta cuando ya se está en esa ruta,
     * pero eso es una coincidencia de la ruta y no una decisión.
     */
    login: (usuario: string, contrasenia: string) => pedir<SesionApi>('/auth/login', { method: 'POST', body: JSON.stringify({ usuario, contrasenia }) }, { redirigirEn401: false }),

    logout: () => pedir<void>('/auth/logout', { method: 'POST' }, { redirigirEn401: false }),

    /**
     * `null` cuando **no hay sesión**: un 401 acá es la respuesta esperada, no un error.
     *
     * Cualquier otro fallo —un 5xx, la base caída, la red cortada— **se propaga**. Antes
     * se tragaba todo con un `.catch(() => null)`, y eso equiparaba «la base no responde»
     * con «no hay sesión»: bastaba un hipo de la base para que el contexto pusiera el
     * usuario en `null` y la guarda echara al login a alguien que estaba trabajando, con
     * el formulario a medio llenar. La sesión vive en memoria de la API y seguía intacta.
     */
    sesion: () =>
        pedir<SesionApi>('/auth/sesion', {}, { redirigirEn401: false }).catch((error: unknown) => {
            if (error instanceof ErrorHttp && error.estado === 401) {
                return null;
            }

            throw error;
        })
};
