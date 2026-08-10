import { Rol, Usuario } from '@/types';
import { rolesService, usuariosService } from './index';

/**
 * Sesión del usuario logueado.
 *
 * TODO (#8): hoy no hay login, así que se devuelve el primer usuario activo con rol
 * de administrador para poder trabajar. Cuando exista el login real, `usuarioDeLaSesion()`
 * pasa a leer el usuario guardado al iniciar sesión y el resto del código no se toca.
 */

export const CLAVE_SESION = 'taller.sesion';

export async function usuarioDeLaSesion(): Promise<Usuario | null> {
    const usuarios = await usuariosService.listar();

    return usuarios.find((usuario) => usuario.activo) ?? null;
}

export async function rolDeLaSesion(): Promise<Rol | null> {
    const usuario = await usuarioDeLaSesion();

    if (!usuario) {
        return null;
    }

    return rolesService.obtener(usuario.rolId);
}
