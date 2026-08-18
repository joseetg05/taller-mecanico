import { ConsultaPermisos, PaginaDePermisos, Permiso, PermisoNuevo } from '@/types';
import { ErrorDeNegocio, PermisosService } from '../contratos';
import { demora, escribirPermisos, leerPermisos, leerRoles, siguienteId } from './almacen';
import { csvAPantallas } from '../../data/pantallas';

const normalizar = (texto: string) => texto.trim().toLowerCase();

const TAMANIO_POR_DEFECTO = 10;

/** Mismos criterios de orden que acepta `sp_Permisos_Listar`. */
const COMPARADORES: Record<string, (a: Permiso, b: Permiso) => number> = {
    nombre: (a, b) => a.nombre.localeCompare(b.nombre),
    nombre_desc: (a, b) => b.nombre.localeCompare(a.nombre),
    modulo: (a, b) => a.modulo.localeCompare(b.modulo) || a.nombre.localeCompare(b.nombre),
    modulo_desc: (a, b) => b.modulo.localeCompare(a.modulo) || a.nombre.localeCompare(b.nombre),
    estado: (a, b) => Number(a.activo) - Number(b.activo) || a.nombre.localeCompare(b.nombre),
    estado_desc: (a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre)
};

function validarNombreLibre(permisos: Permiso[], nombre: string, idAExcluir?: number): void {
    const repetido = permisos.some((permiso) => normalizar(permiso.nombre) === normalizar(nombre) && permiso.id !== idAExcluir);

    if (repetido) {
        throw new ErrorDeNegocio('Ya existe un permiso con ese nombre.');
    }
}

/** Cuántos roles tienen la clave del permiso en su CSV: equivale a `PermisosXRoles`. */
function rolesQueLoUsan(nombre: string): number {
    return leerRoles().filter((rol) => csvAPantallas(rol.pantallas).includes(nombre)).length;
}

export const permisosLocal: PermisosService = {
    async listar(consulta: ConsultaPermisos = {}): Promise<PaginaDePermisos> {
        const pagina = consulta.pagina ?? 1;
        const tamanioPagina = consulta.tamanioPagina ?? TAMANIO_POR_DEFECTO;
        const busqueda = normalizar(consulta.busqueda ?? '');

        const filtrados = leerPermisos().filter(
            (permiso) =>
                !busqueda ||
                normalizar(permiso.nombre).includes(busqueda) ||
                normalizar(permiso.descripcion ?? '').includes(busqueda) ||
                normalizar(permiso.modulo ?? '').includes(busqueda)
        );

        const ordenados = [...filtrados].sort(COMPARADORES[consulta.orden ?? ''] ?? COMPARADORES.modulo);
        const desde = (pagina - 1) * tamanioPagina;

        return demora({
            items: ordenados.slice(desde, desde + tamanioPagina),
            total: ordenados.length,
            pagina,
            tamanioPagina
        });
    },

    async obtener(id) {
        return demora(leerPermisos().find((permiso) => permiso.id === id) ?? null);
    },

    async crear(datos: PermisoNuevo) {
        const permisos = leerPermisos();
        validarNombreLibre(permisos, datos.nombre);

        const nuevo: Permiso = {
            id: siguienteId(permisos),
            nombre: datos.nombre.trim(),
            descripcion: datos.descripcion.trim(),
            modulo: datos.modulo.trim(),
            activo: datos.activo
        };

        escribirPermisos([...permisos, nuevo]);

        return demora(nuevo);
    },

    async actualizar(id, cambios) {
        const permisos = leerPermisos();
        const actual = permisos.find((permiso) => permiso.id === id);

        if (!actual) {
            throw new ErrorDeNegocio('El permiso no existe.');
        }

        if (cambios.nombre) {
            validarNombreLibre(permisos, cambios.nombre, id);
        }

        const actualizado: Permiso = { ...actual, ...cambios, id };
        escribirPermisos(permisos.map((permiso) => (permiso.id === id ? actualizado : permiso)));

        return demora(actualizado);
    },

    async eliminar(id) {
        const permisos = leerPermisos();
        const permiso = permisos.find((item) => item.id === id);

        if (!permiso) {
            throw new ErrorDeNegocio('El permiso no existe.');
        }

        // Mismo criterio que `sp_Permisos_Eliminar`: si está asignado, se desactiva.
        if (rolesQueLoUsan(permiso.nombre) > 0) {
            throw new ErrorDeNegocio('No se puede eliminar: el permiso está asignado a uno o más roles.');
        }

        escribirPermisos(permisos.filter((item) => item.id !== id));
        await demora(null);
    }
};
