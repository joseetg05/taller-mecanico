import { Rol, RolNuevo } from '@/types';
import { ErrorDeNegocio, RolesService } from '../contratos';
import { demora, escribirRoles, leerRoles, leerUsuarios, siguienteId } from './almacen';

const normalizar = (texto: string) => texto.trim().toLowerCase();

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

        const nuevo: Rol = { ...datos, nombre: datos.nombre.trim(), id: siguienteId(roles) };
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

        const actualizado: Rol = { ...actual, ...cambios, id };
        escribirRoles(roles.map((rol) => (rol.id === id ? actualizado : rol)));

        return demora(actualizado);
    },

    async eliminar(id) {
        const roles = leerRoles();

        if (!roles.some((rol) => rol.id === id)) {
            throw new ErrorDeNegocio('El rol no existe.');
        }

        // Equivale a la FK que tendrá la tabla de usuarios contra la de roles.
        const enUso = leerUsuarios().filter((usuario) => usuario.rolId === id).length;

        if (enUso > 0) {
            throw new ErrorDeNegocio(`No se puede eliminar: hay ${enUso} usuario(s) con este rol.`);
        }

        escribirRoles(roles.filter((rol) => rol.id !== id));
        await demora(null);
    }
};
