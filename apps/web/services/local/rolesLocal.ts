import { Rol, RolNuevo } from '@/types';
import { ErrorDeNegocio, RolesService } from '../contratos';
import { demora, escribirRoles, leerPermisos, leerRoles, leerUsuarios, siguienteId } from './almacen';
import { ordenarClaves } from '../../data/permisos';
import { MENSAJE_NOMBRE_REPETIDO, MENSAJE_NO_DESACTIVAR_ROL_PROPIO, MENSAJE_SIN_PERMISOS, mensajeRolEnUso } from '../../data/roles';
import { sesionGuardada } from './sesionGuardada';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/**
 * Cuenta los usuarios que tienen el rol (criterio 1 de la #37). Contra la API esto lo
 * resuelve `sp_Roles_Listar` en la misma fila; acá se cuenta sobre `localStorage`, que
 * es el equivalente de `RolesXUsuarios`.
 */
const conUsuariosAsignados = (rol: Rol): Rol => ({
    ...rol,
    usuariosAsignados: leerUsuarios().filter((usuario) => usuario.rolesIds.includes(rol.id)).length
});

/**
 * Mismas reglas que `sp_PermisosXRoles_Asignar`: el rol sin permisos se rechaza y las
 * claves fuera del catálogo (o inactivas) no se asignan.
 */
function validarPermisos(permisos: string[]): string[] {
    const claves = ordenarClaves(permisos ?? []);

    if (claves.length === 0) {
        throw new ErrorDeNegocio(MENSAJE_SIN_PERMISOS);
    }

    const catalogo = leerPermisos();
    const desconocidas = claves.filter((clave) => !catalogo.some((permiso) => permiso.nombre === clave && permiso.activo));

    if (desconocidas.length > 0) {
        throw new ErrorDeNegocio(`Hay permisos que no existen en el catálogo o están inactivos: ${desconocidas.join(', ')}.`);
    }

    return claves;
}

function validarNombreLibre(roles: Rol[], nombre: string, idAExcluir?: number): void {
    const repetido = roles.some((rol) => normalizar(rol.nombre) === normalizar(nombre) && rol.id !== idAExcluir);

    if (repetido) {
        // El literal del criterio 3 de la #35, sin el nombre interpolado: la API dice
        // exactamente esto y el mock tiene que decir lo mismo.
        throw new ErrorDeNegocio(MENSAJE_NOMBRE_REPETIDO);
    }
}

/**
 * Criterio 5 de la #36 en el mock: los roles del usuario logueado, para no dejarlo
 * desactivar uno propio. La sesión del mock vive en `taller.sesion` —y por eso la #33 la
 * movió a su propio módulo—, así que la regla se puede replicar sin servidor.
 *
 * Se rechaza cualquier rol propio, no sólo el último activo: la misma decisión que la
 * API (ver `MENSAJE_NO_DESACTIVAR_ROL_PROPIO`).
 */
function rechazarDesactivarRolPropio(id: number, activo: boolean): void {
    if (activo) {
        return;
    }

    const sesion = sesionGuardada();
    const yo = sesion ? leerUsuarios().find((usuario) => usuario.id === sesion.usuarioId) : null;

    if (yo?.rolesIds.includes(id)) {
        throw new ErrorDeNegocio(MENSAJE_NO_DESACTIVAR_ROL_PROPIO);
    }
}

export const rolesLocal: RolesService = {
    async listar() {
        return demora(leerRoles().map(conUsuariosAsignados));
    },

    async obtener(id) {
        const rol = leerRoles().find((item) => item.id === id);

        return demora(rol ? conUsuariosAsignados(rol) : null);
    },

    async crear(datos: RolNuevo) {
        const roles = leerRoles();
        validarNombreLibre(roles, datos.nombre);

        const nuevo: Rol = { ...datos, nombre: datos.nombre.trim(), permisos: validarPermisos(datos.permisos), id: siguienteId(roles), usuariosAsignados: 0 };
        escribirRoles([...roles, nuevo]);

        return demora(nuevo);
    },

    async actualizar(id, cambios) {
        const roles = leerRoles();
        const actual = roles.find((rol) => rol.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El rol no existe.');
        }

        if (cambios.nombre) {
            validarNombreLibre(roles, cambios.nombre, id);
        }

        const actualizado: Rol = {
            ...actual,
            ...cambios,
            // `undefined` no toca la relación, igual que el `@Permisos` en NULL del SP.
            permisos: cambios.permisos === undefined ? actual.permisos : validarPermisos(cambios.permisos),
            id
        };
        escribirRoles(roles.map((rol) => (rol.id === id ? actualizado : rol)));

        return demora(conUsuariosAsignados(actualizado));
    },

    async cambiarEstado(id, activo) {
        const roles = leerRoles();
        const actual = roles.find((rol) => rol.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El rol no existe.');
        }

        rechazarDesactivarRolPropio(id, activo);

        // Sólo el estado, igual que `sp_Roles_CambiarEstado`: ni el nombre ni los permisos.
        const actualizado: Rol = { ...actual, activo };
        escribirRoles(roles.map((rol) => (rol.id === id ? actualizado : rol)));

        return demora(conUsuariosAsignados(actualizado));
    },

    async eliminar(id) {
        const roles = leerRoles();

        if (!roles.some((rol) => rol.id === id)) {
            throw new ErrorDeNegocio('El rol no existe.');
        }

        // Equivale a la FK de `RolesXUsuarios` contra `Roles`: un rol asignado a alguien
        // no se borra, aunque ese alguien tenga además otros roles (#24).
        const enUso = leerUsuarios().filter((usuario) => usuario.rolesIds.includes(id)).length;

        if (enUso > 0) {
            // Criterio 4 de la #36: el literal con la cantidad, el mismo que redacta
            // `sp_Roles_Eliminar` contra la API.
            throw new ErrorDeNegocio(mensajeRolEnUso(enUso));
        }

        escribirRoles(roles.filter((rol) => rol.id !== id));
        await demora(null);
    }
};
