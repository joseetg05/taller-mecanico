import { Bodega, BodegaNueva, CambiosDeBodega } from '@/types';
import { BodegasService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';
import { MENSAJE_BODEGA_CON_EXISTENCIAS, MENSAJE_NOMBRE_REPETIDO, MENSAJE_NOMBRE_REQUERIDO } from '../../data/inventario';

/**
 * Bodegas en memoria (#86).
 *
 * Arranca con una bodega, igual que la base.
 *
 * **Más pobre que la API y anotado**: el mock no tiene tabla de existencias ni de movimientos, así que
 * `productosConExistencia` y `tieneMovimientos` quedan en cero y **la regla del criterio 3 no se puede
 * disparar sin API**. No es más permisivo por diseño —la validación existe y corre—, es que no hay datos
 * con los que activarla.
 */
let bodegas: Bodega[] = [
    {
        id: 1,
        nombre: 'Bodega principal',
        ubicacion: 'Taller',
        activo: true,
        productosConExistencia: 0,
        unidadesEnExistencia: 0,
        tieneMovimientos: false,
        productosPredeterminados: 0
    }
];

const nombreRepetido = (nombre: string, id?: number) =>
    bodegas.some((bodega) => bodega.nombre.trim().toLowerCase() === nombre.trim().toLowerCase() && bodega.id !== id);

export const bodegasLocal: BodegasService = {
    async listar() {
        return demora([...bodegas].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    },

    async obtener(id) {
        return demora(bodegas.find((bodega) => bodega.id === id) ?? null);
    },

    async crear(datos: BodegaNueva) {
        const nombre = datos.nombre?.trim() ?? '';

        if (!nombre) {
            throw new ErrorDeNegocio(MENSAJE_NOMBRE_REQUERIDO);
        }

        /* El nombre único no lo pide ningún criterio: dos bodegas «Principal» no ayudan a nadie. */
        if (nombreRepetido(nombre)) {
            throw new ErrorDeNegocio(MENSAJE_NOMBRE_REPETIDO);
        }

        const nueva: Bodega = {
            id: bodegas.reduce((maximo, bodega) => Math.max(maximo, bodega.id), 0) + 1,
            nombre,
            ubicacion: datos.ubicacion?.trim() || null,
            activo: datos.activo ?? true,
            productosConExistencia: 0,
            unidadesEnExistencia: 0,
            tieneMovimientos: false,
            productosPredeterminados: 0
        };

        bodegas = [...bodegas, nueva];

        return demora(nueva);
    },

    /** **Parcial**: lo que no viaja no se toca; `null` o `''` borran la ubicación. */
    async actualizar(id: number, cambios: CambiosDeBodega) {
        const bodega = bodegas.find((item) => item.id === id);

        if (!bodega) {
            throw new ErrorDeNegocio('La bodega indicada no existe.');
        }

        const nombre = cambios.nombre === undefined ? bodega.nombre : cambios.nombre.trim();

        if (!nombre) {
            throw new ErrorDeNegocio(MENSAJE_NOMBRE_REQUERIDO);
        }

        if (nombreRepetido(nombre, id)) {
            throw new ErrorDeNegocio(MENSAJE_NOMBRE_REPETIDO);
        }

        const actualizada: Bodega = {
            ...bodega,
            nombre,
            ubicacion: cambios.ubicacion === undefined ? bodega.ubicacion : cambios.ubicacion === null || cambios.ubicacion.trim() === '' ? null : cambios.ubicacion.trim()
        };

        bodegas = bodegas.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
    },

    /** Criterio 3: la misma regla que el procedimiento, con los datos que el mock tenga. */
    async cambiarEstado(id: number, activo: boolean) {
        const bodega = bodegas.find((item) => item.id === id);

        if (!bodega) {
            throw new ErrorDeNegocio('La bodega indicada no existe.');
        }

        if (!activo && bodega.productosConExistencia > 0) {
            throw new ErrorDeNegocio(MENSAJE_BODEGA_CON_EXISTENCIAS);
        }

        const actualizada: Bodega = { ...bodega, activo };
        bodegas = bodegas.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
    }
};
