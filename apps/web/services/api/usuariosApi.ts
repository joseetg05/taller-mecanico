import { Usuario } from '@/types';
import { ContraseniaTemporal, UsuariosService } from '../contratos';
import { pedir } from './cliente';

export const usuariosApi: UsuariosService = {
    listar: () => pedir<Usuario[]>('/usuarios'),
    obtener: (id) => pedir<Usuario | null>(`/usuarios/${id}`),
    crear: (datos) => pedir<Usuario>('/usuarios', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, cambios) => pedir<Usuario>(`/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),
    // Endpoint propio: va por `sp_Usuarios_CambiarEstado`, que sólo puede tocar `Estado`.
    cambiarEstado: (id, activo) => pedir<Usuario>(`/usuarios/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }),
    eliminar: (id) => pedir<void>(`/usuarios/${id}`, { method: 'DELETE' }),

    /**
     * Autoservicio, así que va al módulo `auth` y no a `/usuarios`: el endpoint no pide
     * ningún permiso del catálogo, sólo sesión válida.
     *
     * El `id` no se envía a propósito (trampa 4 de la #28): quién cambia la contraseña
     * lo decide la cookie de sesión del lado del servidor.
     */
    cambiarContraseniaPropia: (_id, contraseniaActual, contraseniaNueva) =>
        // `redirigirEn401: false`: acá un 401 sería de la sesión, no de la contraseña
        // —la actual incorrecta responde 400—, y el diálogo tiene que poder mostrar el
        // mensaje en vez de que el manejo global saque al usuario al login.
        pedir<void>('/auth/contrasenia', { method: 'POST', body: JSON.stringify({ contraseniaActual, contraseniaNueva }) }, { redirigirEn401: false }),

    /**
     * Administración, así que va a `/usuarios` y no a `auth` (#29). El endpoint pide
     * `usuarios/modificar`; sin ese permiso responde 403 y lo audita solo.
     */
    restablecerContrasenia: (id) => pedir<ContraseniaTemporal>(`/usuarios/${id}/contrasenia`, { method: 'POST' })
};
