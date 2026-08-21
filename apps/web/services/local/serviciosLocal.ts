import { Servicio } from '@/types';
import { ErrorDeNegocio, ServiciosService } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { MENSAJE_PRECIO_INVALIDO, MENSAJE_SERVICIO_INEXISTENTE } from '../../data/servicios';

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
