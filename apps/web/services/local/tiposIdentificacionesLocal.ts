import { TipoIdentificacion, TipoIdentificacionNuevo } from '@/types';
import { ErrorDeNegocio, TiposIdentificacionesService } from '../contratos';
import { demora, escribirTiposIdentificaciones, leerTiposIdentificaciones, siguienteId } from './almacen';
import { MENSAJE_NOMBRE_TIPO_REPETIDO, MENSAJE_NOMBRE_TIPO_REQUERIDO, MENSAJE_TIPO_EN_USO } from '../../data/tipos-identificaciones';

const normalizar = (texto: string) => texto.trim().toLowerCase();

const validar = (datos: Pick<TipoIdentificacionNuevo, 'codigo' | 'nombre'>, idAExcluir?: number): void => {
    if (!datos.nombre.trim()) {
        throw new ErrorDeNegocio(MENSAJE_NOMBRE_TIPO_REQUERIDO);
    }

    const repetido = leerTiposIdentificaciones().some((tipo) => tipo.id !== idAExcluir && normalizar(tipo.nombre) === normalizar(datos.nombre));

    if (repetido) {
        throw new ErrorDeNegocio(MENSAJE_NOMBRE_TIPO_REPETIDO);
    }
};

const estaEnUso = (id: number): boolean => id <= 2;

export const tiposIdentificacionesLocal: TiposIdentificacionesService = {
    async listar() {
        return demora(leerTiposIdentificaciones());
    },

    async obtener(id) {
        return demora(leerTiposIdentificaciones().find((tipo) => tipo.id === id) ?? null);
    },

    async crear(datos) {
        validar(datos);
        const tipos = leerTiposIdentificaciones();
        const nuevo: TipoIdentificacion = {
            id: siguienteId(tipos),
            codigo: datos.codigo.trim(),
            nombre: datos.nombre.trim(),
            activo: datos.activo ?? true
        };
        escribirTiposIdentificaciones([...tipos, nuevo]);
        return demora(nuevo);
    },

    async actualizar(id, cambios) {
        const tipos = leerTiposIdentificaciones();
        const actual = tipos.find((tipo) => tipo.id === id);
        if (!actual) throw new ErrorDeNegocio('El registro no existe.');
        const actualizado = { ...actual, ...cambios, codigo: cambios.codigo?.trim() ?? actual.codigo, nombre: cambios.nombre?.trim() ?? actual.nombre };
        validar(actualizado, id);
        escribirTiposIdentificaciones(tipos.map((tipo) => (tipo.id === id ? actualizado : tipo)));
        return demora(actualizado);
    },

    async cambiarEstado(id, activo) {
        const tipos = leerTiposIdentificaciones();
        const actual = tipos.find((tipo) => tipo.id === id);
        if (!actual) throw new ErrorDeNegocio('El registro no existe.');
        const actualizado = { ...actual, activo };
        escribirTiposIdentificaciones(tipos.map((tipo) => (tipo.id === id ? actualizado : tipo)));
        return demora(actualizado);
    },

    async eliminar(id) {
        const tipos = leerTiposIdentificaciones();
        if (!tipos.some((tipo) => tipo.id === id)) throw new ErrorDeNegocio('El registro no existe.');
        if (estaEnUso(id)) throw new ErrorDeNegocio(MENSAJE_TIPO_EN_USO);
        escribirTiposIdentificaciones(tipos.filter((tipo) => tipo.id !== id));
        await demora(undefined);
    }
};
