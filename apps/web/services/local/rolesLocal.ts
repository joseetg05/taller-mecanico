import { Rol, RolNuevo } from '@/types';
import { ErrorDeNegocio, RolesService } from '../contratos';
import { demora, escribirRoles, leerPermisos, leerRoles, leerUsuarios, siguienteId } from './almacen';
import { ordenarClaves } from '../../data/permisos';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/**
 * Mismas reglas que `sp_PermisosXRoles_Asignar`: el rol sin permisos se rechaza y las
 * claves fuera del catálogo (o inactivas) no se asignan.
 */
function validarPermisos(permisos: string[]): string[] {
    const claves = ordenarClaves(permisos ?? []);

    if (claves.length === 0) {
        throw new ErrorDeNegocio('Debe asignar al menos un permiso al rol.');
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
        throw new ErrorDeNegocio(`Ya existe un rol con el nombre "${nombre}".`);
    }
}

export const rolesLocal: RolesService = {
    async listar() {
        return demora(leerRoles());
    },

    async obtener(id) {
        return demora(leerRoles().find((rol) => rol.id === id) ?? null);
    },

    async crear(datos: RolNuevo) {
        const roles = leerRoles();
        validarNombreLibre(roles, datos.nombre);

        const nuevo: Rol = { ...datos, nombre: datos.nombre.trim(), permisos: validarPermisos(datos.permisos), id: siguienteId(roles) };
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

        return demora(actualizado);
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
            throw new ErrorDeNegocio(`No se puede eliminar: hay ${enUso} usuario(s) con este rol.`);
        }

        escribirRoles(roles.filter((rol) => rol.id !== id));
        await demora(null);
    }
};
