import { Usuario, UsuarioNuevo } from '@/types';
import { ErrorDeNegocio, UsuariosService } from '../contratos';
import { UsuarioAlmacenado, demora, escribirUsuarios, leerEmpleados, leerUsuarios, siguienteId } from './almacen';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/** El nombre de usuario es único: la API lo validará con un índice, acá se chequea a mano. */
function validarUsuarioLibre(usuarios: UsuarioAlmacenado[], nombreUsuario: string, idAExcluir?: number): void {
    const repetido = usuarios.some((usuario) => normalizar(usuario.usuario) === normalizar(nombreUsuario) && usuario.id !== idAExcluir);

    if (repetido) {
        throw new ErrorDeNegocio(`Ya existe un usuario con el nombre "${nombreUsuario}".`);
    }
}

/** `Usuarios.EmpleadoID` es NOT NULL y con llave foránea: el mock valida lo mismo. */
function validarEmpleado(empleadoId: number): void {
    if (!leerEmpleados().some((empleado) => empleado.id === empleadoId)) {
        throw new ErrorDeNegocio('El empleado seleccionado no existe.');
    }
}

/** El nombre no se guarda: sale de `Empleados.Nombre`, igual que en la base. */
function conNombre(usuario: UsuarioAlmacenado): Usuario {
    return { ...usuario, nombre: leerEmpleados().find((empleado) => empleado.id === usuario.empleadoId)?.nombre ?? '' };
}

export const usuariosLocal: UsuariosService = {
    async listar() {
        return demora(leerUsuarios().map(conNombre));
    },

    async obtener(id) {
        const usuario = leerUsuarios().find((item) => item.id === id);

        return demora(usuario ? conNombre(usuario) : null);
    },

    async crear(datos: UsuarioNuevo) {
        const usuarios = leerUsuarios();
        validarUsuarioLibre(usuarios, datos.usuario);
        validarEmpleado(datos.empleadoId);

        const nuevo: UsuarioAlmacenado = { ...datos, usuario: datos.usuario.trim(), id: siguienteId(usuarios) };
        escribirUsuarios([...usuarios, nuevo]);

        return demora(conNombre(nuevo));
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

        if (cambios.empleadoId !== undefined) {
            validarEmpleado(cambios.empleadoId);
        }

        const actualizado: UsuarioAlmacenado = { ...actual, ...cambios, id };
        escribirUsuarios(usuarios.map((usuario) => (usuario.id === id ? actualizado : usuario)));

        return demora(conNombre(actualizado));
    },

    async cambiarEstado(id, activo) {
        return this.actualizar(id, { activo });
    },

    async eliminar(id) {
        const usuarios = leerUsuarios();

        if (!usuarios.some((usuario) => usuario.id === id)) {
            throw new ErrorDeNegocio('El usuario no existe.');
        }

        escribirUsuarios(usuarios.filter((usuario) => usuario.id !== id));
        await demora(null);
    }
};
