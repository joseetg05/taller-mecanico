import { Servicio, ServicioNuevo, CambiosDeServicio } from '@/types';
import { ErrorDeNegocio, ServiciosService } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { MENSAJE_PRECIO_INVALIDO, MENSAJE_SERVICIO_INEXISTENTE } from '../../data/servicios';
import { categoriasServiciosLocal } from './categoriasServiciosLocal';
import { impuestosLocal } from './impuestosLocal';

/**
 * Catálogo de servicios en memoria (#79).
 *
 * Arranca con la misma semilla que ya usaban el diagnóstico y la orden, así que el mock no inventa un
 * catálogo paralelo.
 *
 * **Más pobre que la API y anotado**: no hay bitácora, así que **el precio anterior no queda registrado
 * en ningún lado**. Contra la API ese registro es obligatorio y transaccional — es el histórico de
 * precios—.
 */
let servicios: Servicio[] | null = null;

const lista = (): Servicio[] => {
    if (servicios === null) {
        servicios = CATALOGOS_DE_DIAGNOSTICOS.servicios.map((item) => ({
            id: item.id,
            codigoInterno: item.codigoInterno,
            nombre: item.nombre,
            descripcion: null,
            categoriaId: null,
            categoria: null,
            precioBase: item.precioBase,
            impuestoId: null,
            porcentajeImpuesto: null,
            activo: true,
            /* El mock no puede contar documentos: no tiene las tablas de detalle. */
            usosEnOrdenes: 0,
            usosEnCotizaciones: 0
        }));
    }

    return servicios;
};

export const serviciosLocal: ServiciosService = {
    async listar() {
        return demora([...lista()].sort((a, b) => a.nombre.localeCompare(b.nombre)));
    },

    async obtener(id) {
        return demora(lista().find((servicio) => servicio.id === id) ?? null);
    },

    /** #78. Alta general — resuelve el nombre de categoría y el porcentaje del impuesto. */
    async crear(datos: ServicioNuevo) {
        if (lista().some((s) => s.codigoInterno.toLowerCase() === datos.codigoInterno.trim().toLowerCase())) {
            throw new ErrorDeNegocio('Ya existe un servicio con ese código interno.');
        }

        const categorias = await categoriasServiciosLocal.listar();
        const impuestos = await impuestosLocal.listar();
        const categoria = categorias.find((c) => c.id === datos.categoriaServicioId) ?? null;
        const impuesto = impuestos.find((i) => i.id === datos.impuestoId) ?? null;

        const nuevo: Servicio = {
            id: lista().length ? Math.max(...lista().map((s) => s.id)) + 1 : 1,
            codigoInterno: datos.codigoInterno.trim(),
            nombre: datos.nombre.trim(),
            descripcion: datos.descripcion?.trim() ?? null,
            categoriaId: datos.categoriaServicioId,
            categoria: categoria?.nombre ?? null,
            precioBase: datos.precioBase,
            impuestoId: datos.impuestoId,
            porcentajeImpuesto: impuesto?.porcentaje ?? null,
            activo: datos.estado ?? true,
            usosEnOrdenes: 0,
            usosEnCotizaciones: 0
        };

        servicios = [...lista(), nuevo];
        return demora(nuevo);
    },

    /** #78. Edición general — nunca toca `precioBase`. */
    async actualizar(id, cambios: CambiosDeServicio) {
        const servicio = lista().find((item) => item.id === id);
        if (!servicio) {
            throw new ErrorDeNegocio(MENSAJE_SERVICIO_INEXISTENTE);
        }

        let categoria = servicio.categoria;
        let categoriaId = servicio.categoriaId;
        if (cambios.categoriaServicioId !== undefined) {
            const categorias = await categoriasServiciosLocal.listar();
            categoriaId = cambios.categoriaServicioId;
            categoria = categorias.find((c) => c.id === cambios.categoriaServicioId)?.nombre ?? null;
        }

        let porcentajeImpuesto = servicio.porcentajeImpuesto;
        let impuestoId = servicio.impuestoId;
        if (cambios.impuestoId !== undefined) {
            const impuestos = await impuestosLocal.listar();
            impuestoId = cambios.impuestoId;
            porcentajeImpuesto = impuestos.find((i) => i.id === cambios.impuestoId)?.porcentaje ?? null;
        }

        const actualizado: Servicio = {
            ...servicio,
            codigoInterno: cambios.codigoInterno?.trim() ?? servicio.codigoInterno,
            nombre: cambios.nombre?.trim() ?? servicio.nombre,
            descripcion: cambios.descripcion !== undefined ? cambios.descripcion.trim() : servicio.descripcion,
            categoriaId,
            categoria,
            impuestoId,
            porcentajeImpuesto,
            activo: cambios.estado ?? servicio.activo
        };

        servicios = lista().map((item) => (item.id === id ? actualizado : item));
        return demora(actualizado);
    },

    /** #78. Activar o desactivar. */
    async cambiarEstado(id, activo) {
        const servicio = lista().find((item) => item.id === id);
        if (!servicio) {
            throw new ErrorDeNegocio(MENSAJE_SERVICIO_INEXISTENTE);
        }

        const actualizado: Servicio = { ...servicio, activo };
        servicios = lista().map((item) => (item.id === id ? actualizado : item));
        return demora(actualizado);
    },

    /** #78. Borrado físico. */
    async eliminar(id) {
        const servicio = lista().find((item) => item.id === id);
        if (!servicio) {
            throw new ErrorDeNegocio(MENSAJE_SERVICIO_INEXISTENTE);
        }

        servicios = lista().filter((item) => item.id !== id);
        return demora(undefined);
    },

    /** Criterio 5: la misma validación que el procedimiento. El mock no es más permisivo. */
    async actualizarPrecio(id: number, precioBase: number) {
        if (!(precioBase > 0)) {
            throw new ErrorDeNegocio(MENSAJE_PRECIO_INVALIDO);
        }

        const servicio = lista().find((item) => item.id === id);

        if (!servicio) {
            throw new ErrorDeNegocio(MENSAJE_SERVICIO_INEXISTENTE);
        }

        const actualizado: Servicio = { ...servicio, precioBase };
        servicios = lista().map((item) => (item.id === id ? actualizado : item));

        return demora(actualizado);
    }
};
