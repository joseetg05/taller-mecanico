import { Usuario, UsuarioNuevo } from '@/types';
import { ErrorDeNegocio, UsuariosService } from '../contratos';
import { demora, escribirUsuarios, leerUsuarios, siguienteId } from './almacen';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/** El nombre de usuario es único: la API lo validará con un índice, acá se chequea a mano. */
function validarUsuarioLibre(usuarios: Usuario[], nombreUsuario: string, idAExcluir?: number): void {
    const repetido = usuarios.some((usuario) => normalizar(usuario.usuario) === normalizar(nombreUsuario) && usuario.id !== idAExcluir);

    if (repetido) {
        throw new ErrorDeNegocio(`Ya existe un usuario con el nombre "${nombreUsuario}".`);
    }
}

export const usuariosLocal: UsuariosService = {
    async listar() {
        return demora(leerUsuarios());
    },

    async obtener(id) {
        return demora(leerUsuarios().find((usuario) => usuario.id === id) ?? null);
    },

    async crear(datos: UsuarioNuevo) {
        const usuarios = leerUsuarios();
        validarUsuarioLibre(usuarios, datos.usuario);

        const nuevo: Usuario = { ...datos, usuario: datos.usuario.trim(), id: siguienteId(usuarios) };
        escribirUsuarios([...usuarios, nuevo]);

        return demora(nuevo);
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

        const actualizado: Usuario = { ...actual, ...cambios, id };
        escribirUsuarios(usuarios.map((usuario) => (usuario.id === id ? actualizado : usuario)));

        return demora(actualizado);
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
