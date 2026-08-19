import { RolAsignado, Usuario, UsuarioNuevo } from '@/types';
import { LARGO_MINIMO_CONTRASENIA, MENSAJE_ACTUAL_INCORRECTA, MENSAJE_LARGO_MINIMO_CONTRASENIA, generarContraseniaTemporal } from '../../data/contrasenia';
import { MENSAJE_NO_SOBRE_UNO_MISMO, MENSAJE_USUARIO_O_CORREO_REPETIDO } from '../../data/usuarios';
import { ErrorDeNegocio, UsuariosService } from '../contratos';
import { UsuarioAlmacenado, demora, escribirUsuarios, leerEmpleados, leerRoles, leerUsuarios, siguienteId } from './almacen';
import { sesionGuardada } from './sesionGuardada';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/** El nombre de usuario es único. Mismo mensaje que devuelve `sp_Usuarios_Insertar`. */
function validarUsuarioLibre(usuarios: UsuarioAlmacenado[], nombreUsuario: string, idAExcluir?: number): void {
    const repetido = usuarios.some((usuario) => normalizar(usuario.usuario) === normalizar(nombreUsuario) && usuario.id !== idAExcluir);

    if (repetido) {
        throw new ErrorDeNegocio(MENSAJE_USUARIO_O_CORREO_REPETIDO);
    }
}

/**
 * El correo también es único (#32, criterio 3), en el alta y en la edición, igual que en
 * los procedimientos. Sin esto el mock era más permisivo que la API justo en el caso que
 * trae el tiquete, y el flujo se probaba distinto en el modo en el que se desarrolla la
 * pantalla (trampa 4 del contexto).
 *
 * Los correos vacíos no son duplicados: `Usuarios.Correo` admite nulos y dos cuentas sin
 * correo tienen que poder existir.
 */
function validarCorreoLibre(usuarios: UsuarioAlmacenado[], correo: string, idAExcluir?: number): void {
    const buscado = normalizar(correo ?? '');

    if (!buscado) {
        return;
    }

    const repetido = usuarios.some((usuario) => normalizar(usuario.correo ?? '') === buscado && usuario.id !== idAExcluir);

    if (repetido) {
        throw new ErrorDeNegocio(MENSAJE_USUARIO_O_CORREO_REPETIDO);
    }
}

/**
 * Criterio 4 y criterio 6 de la #24: el mock valida lo mismo que
 * `sp_RolesXUsuarios_Asignar`, con los mismos mensajes. El mock es más permisivo que la
 * API por naturaleza, así que lo que se pueda replicar se replica.
 */
function validarRoles(rolesIds: number[]): void {
    if (!rolesIds || rolesIds.length === 0) {
        throw new ErrorDeNegocio('Debe asignar al menos un rol al usuario.');
    }

    const roles = leerRoles();
    const invalidos = rolesIds.filter((id) => !roles.some((rol) => rol.id === id && rol.activo));

    if (invalidos.length > 0) {
        throw new ErrorDeNegocio(`Hay roles que no existen o están inactivos: ${invalidos.join(', ')}.`);
    }
}

/**
 * Criterio 4 de la #33: nadie puede desactivarse ni borrarse a sí mismo.
 *
 * El mock no tiene sesión de servidor, pero sí sabe quién está logueado —`taller.sesion`,
 * lo mismo que lee `services/sesion.ts`—, así que puede imponer la misma regla que la
 * API. Sin esto el flujo se probaría distinto justo en el modo en el que se desarrolla
 * la pantalla (trampa 4 del contexto).
 */
function rechazarSobreUnoMismo(id: number): void {
    if (sesionGuardada()?.usuarioId === id) {
        throw new ErrorDeNegocio(MENSAJE_NO_SOBRE_UNO_MISMO);
    }
}

/** `Usuarios.EmpleadoID` es NOT NULL y con llave foránea: el mock valida lo mismo. */
function validarEmpleado(empleadoId: number): void {
    if (!leerEmpleados().some((empleado) => empleado.id === empleadoId)) {
        throw new ErrorDeNegocio('El empleado seleccionado no existe.');
    }
}

/**
 * Forma que ven las pantallas. Ni el nombre ni los roles se guardan resueltos: el
 * nombre sale de `Empleados.Nombre` y los roles de sus identificadores, igual que en la
 * base los resuelven `Empleados` y `sp_RolesXUsuarios_ListarPorUsuario`.
 */
function resolver(usuario: UsuarioAlmacenado): Usuario {
    const { rolesIds, ...resto } = usuario;
    const roles: RolAsignado[] = leerRoles()
        .filter((rol) => rolesIds.includes(rol.id))
        .map((rol) => ({ id: rol.id, nombre: rol.nombre }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre));

    return {
        ...resto,
        nombre: leerEmpleados().find((empleado) => empleado.id === usuario.empleadoId)?.nombre ?? '',
        roles
    };
}

export const usuariosLocal: UsuariosService = {
    async listar() {
        return demora(leerUsuarios().map(resolver));
    },

    async obtener(id) {
        const usuario = leerUsuarios().find((item) => item.id === id);

        return demora(usuario ? resolver(usuario) : null);
    },

    async crear(datos: UsuarioNuevo) {
        const usuarios = leerUsuarios();
        validarUsuarioLibre(usuarios, datos.usuario);
        validarCorreoLibre(usuarios, datos.correo);
        validarEmpleado(datos.empleadoId);
        validarRoles(datos.rolesIds);

        const nuevo: UsuarioAlmacenado = { ...datos, usuario: datos.usuario.trim(), id: siguienteId(usuarios) };
        escribirUsuarios([...usuarios, nuevo]);

        return demora(resolver(nuevo));
    },

    async actualizar(id, cambios) {
        const usuarios = leerUsuarios();
        const actual = usuarios.find((usuario) => usuario.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El usuario no existe.');
        }

        if (cambios.usuario) {
            validarUsuarioLibre(usuarios, cambios.usuario, id);
        }

        if (cambios.correo !== undefined) {
            validarCorreoLibre(usuarios, cambios.correo, id);
        }

        if (cambios.empleadoId !== undefined) {
            validarEmpleado(cambios.empleadoId);
        }

        // `undefined` no toca la relación, igual que el `@Roles` en NULL del SP.
        if (cambios.rolesIds !== undefined) {
            validarRoles(cambios.rolesIds);
        }

        const actualizado: UsuarioAlmacenado = { ...actual, ...cambios, id };
        escribirUsuarios(usuarios.map((usuario) => (usuario.id === id ? actualizado : usuario)));

        return demora(resolver(actualizado));
    },

    async cambiarEstado(id, activo) {
        rechazarSobreUnoMismo(id);

        return this.actualizar(id, { activo });
    },

    /**
     * El mock guarda la contraseña en claro (la semilla es `admin123`), así que la
     * actual se compara así y la nueva se guarda igual. Mismos mensajes que la API:
     * el modo sin `NEXT_PUBLIC_API_URL` tiene que probarse igual que el real.
     *
     * El largo mínimo lo valida la pantalla, igual que contra la API lo valida el DTO.
     */
    async cambiarContraseniaPropia(id, contraseniaActual, contraseniaNueva) {
        const usuarios = leerUsuarios();
        const actual = usuarios.find((usuario) => usuario.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El usuario no existe.');
        }

        if (actual.contrasenia !== contraseniaActual) {
            throw new ErrorDeNegocio(MENSAJE_ACTUAL_INCORRECTA);
        }

        if (contraseniaNueva.length < LARGO_MINIMO_CONTRASENIA) {
            throw new ErrorDeNegocio(MENSAJE_LARGO_MINIMO_CONTRASENIA);
        }

        // Definir la contraseña nueva cancela la obligación que dejó un
        // restablecimiento (#29): contra la API eso lo hace el evento de bitácora.
        escribirUsuarios(usuarios.map((usuario) => (usuario.id === id ? { ...usuario, contrasenia: contraseniaNueva, debeCambiarContrasenia: false } : usuario)));
        await demora(null);
    },

    /**
     * Restablecimiento administrativo (#29). El mock guarda la contraseña en claro, así
     * que la temporal se guarda tal cual y se devuelve una sola vez, igual que la API
     * —que la guarda hasheada— y marca al usuario como obligado a cambiarla.
     */
    async restablecerContrasenia(id) {
        const usuarios = leerUsuarios();

        if (!usuarios.some((usuario) => usuario.id === id)) {
            throw new ErrorDeNegocio('El usuario no existe.');
        }

        const contraseniaTemporal = generarContraseniaTemporal();

        escribirUsuarios(usuarios.map((usuario) => (usuario.id === id ? { ...usuario, contrasenia: contraseniaTemporal, debeCambiarContrasenia: true } : usuario)));

        return demora({ contraseniaTemporal });
    },

    async eliminar(id) {
        const usuarios = leerUsuarios();

        if (!usuarios.some((usuario) => usuario.id === id)) {
            throw new ErrorDeNegocio('El usuario no existe.');
        }

        rechazarSobreUnoMismo(id);

        escribirUsuarios(usuarios.filter((usuario) => usuario.id !== id));
        await demora(null);
    }
};

/**
 * Si la contraseña guardada del usuario es la temporal de un restablecimiento (#29).
 *
 * Va fuera del contrato `UsuariosService` a propósito: contra la API este dato viaja en
 * la sesión —lo resuelve el servidor y el guard lo vuelve a validar en cada petición—,
 * así que no es una operación del servicio de usuarios sino un detalle del mock. Lo usa
 * `services/sesion.ts` sólo en el modo sin `NEXT_PUBLIC_API_URL`.
 */
export function debeCambiarContraseniaLocal(id: number): boolean {
    return Boolean(leerUsuarios().find((usuario) => usuario.id === id)?.debeCambiarContrasenia);
}

/**
 * Sella el ingreso en el usuario guardado (#31, criterio 1). Es el equivalente de lo que
 * hace `sp_Usuarios_RegistrarAcceso` contra la API: sin esto la columna 'Último acceso'
 * diría 'Nunca' para todos en el modo mock, que es el modo en el que se desarrolla la
 * pantalla.
 *
 * Fuera del contrato `UsuariosService`, igual que [[debeCambiarContraseniaLocal]]: contra
 * la API no es una operación del servicio de usuarios, la hace el login del servidor.
 *
 * Se guarda en ISO con `Z` —`toISOString()`— para que la vista formatee igual en los dos
 * modos. Y como en la API: si esto falla, el ingreso se completa igual (criterio 5).
 */
export function registrarAccesoLocal(id: number): void {
    const usuarios = leerUsuarios();

    escribirUsuarios(usuarios.map((usuario) => (usuario.id === id ? { ...usuario, ultimoAcceso: new Date().toISOString() } : usuario)));
}
