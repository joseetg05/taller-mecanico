import { Rol, Usuario } from '@/types';
import { ordenarClaves } from '../data/permisos';
import { ErrorDeNegocio } from './contratos';
import { rolesService, usaApi, usuariosService } from './index';
import { authApi } from './api/authApi';
import { ErrorHttp } from './api/cliente';
import { debeCambiarContraseniaLocal, registrarAccesoLocal } from './local/usuariosLocal';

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

/**
 * Usuario, roles y permisos vigentes.
 *
 * `roles` son todos los roles ACTIVOS del usuario (RF-009, issue #24); un rol
 * desactivado no aparece porque tampoco aporta accesos. `permisos` es la unión de los
 * permisos de todos ellos, y es lo único que hay que mirar para decidir qué se puede
 * hacer: en modo API la resuelve el servidor con `sp_Permisos_ListarPorUsuario`, los
 * mismos que valida el guard.
 */
export interface SesionResuelta {
    usuario: Usuario;
    roles: Rol[];
    permisos: string[];
    /**
     * `true` mientras la contraseña vigente sea la temporal que dejó un
     * restablecimiento (#29, criterio 3). Con esto puesto no se muestra ninguna
     * pantalla: sólo el cambio obligatorio y la salida.
     *
     * Es para la UX. Lo que de verdad cierra el paso es la API, que responde 409 a todo
     * lo que no sea ver la sesión, cambiar la contraseña o cerrar sesión.
     */
    debeCambiarContrasenia: boolean;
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

/** Cómo salió el cierre. Ver `cerrarSesion`. */
export interface ResultadoDeCierre {
    /**
     * `false` sólo cuando no se pudo invalidar la sesión en el servidor: fallo de red o
     * 5xx. Es lo único que amerita el mensaje del criterio 5 de la #27.
     */
    notificado: boolean;
}

/**
 * Cierra la sesión. La local **siempre** se cierra, notificando al servidor o no: el
 * resultado informa, no bloquea (criterio 5 de la #27).
 *
 * Un **401 no es un fallo**: significa que la sesión ya no existía del lado del
 * servidor —venció, o la cerró otra pestaña—, así que el objetivo está cumplido y no
 * hay nada que avisar. Tratarlo como error mostraría el mensaje justo en el caso feliz.
 *
 * En modo mock no hay servidor al que notificar, así que `notificado` es `true`.
 */
export async function cerrarSesion(): Promise<ResultadoDeCierre> {
    let notificado = true;

    if (usaApi) {
        try {
            await authApi.logout();
        } catch (excepcion) {
            notificado = excepcion instanceof ErrorHttp && excepcion.estado === 401;
        }
    }

    // En los dos modos (criterio 2): un `taller.sesion` de una corrida sin API no puede
    // sobrevivir al logout. Sólo la clave de sesión — en modo mock el resto del
    // `localStorage` es la base de datos del sistema.
    olvidarSesionLocal();

    return { notificado };
}

/**
 * Aviso pendiente de mostrar en el login, para el mensaje del criterio 5 de la #27.
 *
 * El cierre y el mensaje ocurren en pantallas distintas: `salir()` redirige a
 * `/auth/login`, que está en otro layout, así que el topbar se desmonta y un toast
 * suyo no llegaría a verse. El aviso se deja acá y lo levanta el login.
 *
 * Va en `sessionStorage` y no en `localStorage` a propósito: es de esta pestaña y de
 * este momento, no un dato que deba sobrevivir a nada.
 */
const CLAVE_AVISO_DE_CIERRE = 'taller.avisoDeCierre';

export const AVISO_SIN_NOTIFICAR = 'Se cerró la sesión localmente, pero no se pudo notificar al servidor.';

export function dejarAvisoDeCierre(mensaje: string): void {
    if (hayNavegador()) {
        window.sessionStorage.setItem(CLAVE_AVISO_DE_CIERRE, mensaje);
    }
}

/** Devuelve el aviso pendiente y lo consume: no se muestra dos veces. */
export function tomarAvisoDeCierre(): string | null {
    if (!hayNavegador()) {
        return null;
    }

    const mensaje = window.sessionStorage.getItem(CLAVE_AVISO_DE_CIERRE);
    window.sessionStorage.removeItem(CLAVE_AVISO_DE_CIERRE);

    return mensaje;
}

/**
 * Valida las credenciales y deja la sesión abierta. `identificador` es el nombre de
 * usuario **o** el correo (criterio 1 de la #26).
 *
 * Los mensajes de error no distinguen usuario inexistente de contraseña incorrecta,
 * para no confirmar qué usuarios existen.
 */
export async function iniciarSesion(identificador: string, contrasenia: string): Promise<SesionResuelta> {
    // Contra la API la contraseña está hasheada: la validación es del servidor, que
    // además responde con la cookie de sesión.
    if (usaApi) {
        const { usuario, roles, permisos, debeCambiarContrasenia } = await authApi.login(identificador.trim(), contrasenia);

        return { usuario, roles, permisos, debeCambiarContrasenia };
    }

    const buscado = identificador.trim().toLowerCase();
    const usuarios = await usuariosService.listar();

    // Nombre de usuario **o** correo, igual que `sp_Usuarios_ObtenerPorNombreOCorreo`
    // en la API (criterio 1 de la #26). El mock no puede ser más estricto que el modo
    // real: si acá sólo se aceptara el nombre, el flujo se probaría distinto.
    const usuario = usuarios.find((item) => item.usuario.trim().toLowerCase() === buscado) ?? usuarios.find((item) => (item.correo ?? '').trim().toLowerCase() === buscado && buscado !== '');

    if (!usuario || usuario.contrasenia !== contrasenia) {
        throw new ErrorDeNegocio('Usuario o contraseña incorrectos.');
    }

    if (!usuario.activo) {
        throw new ErrorDeNegocio('El usuario está inactivo. Contactá a un administrador.');
    }

    const roles = await rolesActivosDe(usuario);

    if (roles.length === 0) {
        throw new ErrorDeNegocio('Los roles asignados no están disponibles. Contactá a un administrador.');
    }

    guardarSesion(usuario.id);

    // Lo que en la API hace `sp_Usuarios_RegistrarAcceso` (#31): sellar la fecha del
    // ingreso. Va después de validar todo — un login rechazado no toca el último acceso
    // (criterio 4) — y no puede impedir la entrada, así que su error se descarta
    // (criterio 5).
    try {
        registrarAccesoLocal(usuario.id);
    } catch {
        // Información de seguimiento: nadie se queda afuera porque no se pudo guardar.
    }

    return { usuario, roles, permisos: unirPermisos(roles), debeCambiarContrasenia: debeCambiarContraseniaLocal(usuario.id) };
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

        return sesion ? { usuario: sesion.usuario, roles: sesion.roles, permisos: sesion.permisos, debeCambiarContrasenia: sesion.debeCambiarContrasenia } : null;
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

    // Un rol desactivado no aporta permisos, pero los de los otros roles siguen
    // valiendo: el mock replica lo que hace `sp_Permisos_ListarPorUsuario`.
    const roles = await rolesActivosDe(usuario);

    return { usuario, roles, permisos: unirPermisos(roles), debeCambiarContrasenia: debeCambiarContraseniaLocal(usuario.id) };
}

/**
 * Los roles activos del usuario, en el mock. Contra la API esto lo resuelve el
 * servidor; acá hay que cruzarlo a mano contra la lista de roles.
 */
async function rolesActivosDe(usuario: Usuario): Promise<Rol[]> {
    const asignados = usuario.roles ?? [];

    if (asignados.length === 0) {
        return [];
    }

    const todos = await rolesService.listar();

    return todos.filter((rol) => rol.activo && asignados.some((asignado) => asignado.id === rol.id));
}

/** Unión de los permisos de varios roles, sin repetidos (criterio 3 de la #24). */
const unirPermisos = (roles: Rol[]): string[] => ordenarClaves(roles.flatMap((rol) => rol.permisos));
