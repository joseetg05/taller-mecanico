import { CambioDeEstadoDeOrdenNuevo, OrdenDeTrabajo, OrdenDeTrabajoNueva } from '@/types';
import { ErrorDeNegocio, OrdenesService } from '../contratos';
import { demora } from './almacen';
import { almacenDeCotizaciones } from './cotizacionesLocal';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import {
    ESTADOS_DE_ORDEN_MOCK,
    ESTADO_INICIAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA,
    MENSAJE_ESTADO_INEXISTENTE,
    MENSAJE_OBSERVACION_REQUERIDA,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_TRANSICION_INVALIDA,
    MENSAJE_PRIORIDAD_INVALIDA,
    PRIORIDADES,
    destinosDesde,
    siguienteCodigo
} from '../../data/ordenes';

/**
 * Órdenes en memoria. Arranca **vacío**: una orden cuelga de una cotización, y en el mock las
 * cotizaciones también arrancan vacías.
 */
let ordenes: OrdenDeTrabajo[] = [];

export const ordenesLocal: OrdenesService = {
    async listar(filtros = {}) {
        let resultado = [...ordenes];

        if (filtros.clienteId) {
            resultado = resultado.filter((item) => item.clienteId === filtros.clienteId);
        }

        if (filtros.vehiculoId) {
            resultado = resultado.filter((item) => item.vehiculoId === filtros.vehiculoId);
        }

        if (filtros.cotizacionId) {
            resultado = resultado.filter((item) => item.cotizacionId === filtros.cotizacionId);
        }

        if (filtros.estadoOrdenId) {
            resultado = resultado.filter((item) => item.estadoOrdenId === filtros.estadoOrdenId);
        }

        if (filtros.prioridad) {
            resultado = resultado.filter((item) => item.prioridad === filtros.prioridad);
        }

        if (filtros.desde) {
            resultado = resultado.filter((item) => (item.fechaApertura ?? '') >= filtros.desde!);
        }

        if (filtros.hasta) {
            const limite = new Date(filtros.hasta);
            limite.setHours(0, 0, 0, 0);
            limite.setDate(limite.getDate() + 1);

            resultado = resultado.filter((item) => (item.fechaApertura ?? '') < limite.toISOString());
        }

        resultado.sort((a, b) => (b.fechaApertura ?? '').localeCompare(a.fechaApertura ?? ''));

        return demora(resultado);
    },

    async obtener(id) {
        return demora(ordenes.find((item) => item.id === id) ?? null);
    },

    /**
     * Criterios 1 a 5. **Las mismas reglas que `sp_OrdenesTrabajo_Insertar`**, y el mock no es más
     * permisivo:
     *
     *   - vehículo y fecha estimada obligatorios, con el literal del criterio 3;
     *   - los tres valores exactos de prioridad, o el CHECK de la base rebotaría;
     *   - **el cliente se deriva de la cotización**, que a su vez lo tomó del diagnóstico: acá no hay
     *     catálogo de vehículos con dueño, así que es la única fuente disponible;
     *   - **la cotización es obligatoria**, con el mismo mensaje que dice por qué (§2.a);
     *   - consecutivo `ORD-<año>-<4 dígitos>`, estado `'Registrada'` y **primer registro del
     *     historial**.
     */
    async crear(datos: OrdenDeTrabajoNueva) {
        if (!datos.vehiculoId || !datos.fechaEstimadaEntrega) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (!PRIORIDADES.some((item) => item.valor === datos.prioridad)) {
            throw new ErrorDeNegocio(MENSAJE_PRIORIDAD_INVALIDA);
        }

        /* §2.a: hoy la columna no admite nulos, así que el mock exige lo mismo que la API. */
        if (!datos.cotizacionId) {
            throw new ErrorDeNegocio(MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA);
        }

        const cotizacion = almacenDeCotizaciones.leer().find((item) => item.id === datos.cotizacionId);

        if (!cotizacion) {
            throw new ErrorDeNegocio('La cotización indicada no existe.');
        }

        if (cotizacion.vehiculoId !== datos.vehiculoId) {
            throw new ErrorDeNegocio('La cotización corresponde a otro vehículo.');
        }

        const estadoInicial = ESTADOS_DE_ORDEN_MOCK.find((estado) => estado.nombre === ESTADO_INICIAL);
        const ahora = new Date();

        const nueva: OrdenDeTrabajo = {
            id: ordenes.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
            codigo: siguienteCodigo(
                ordenes.map((item) => item.codigo),
                ahora.getFullYear()
            ),
            cotizacionId: cotizacion.id,
            codigoCotizacion: cotizacion.codigo,
            clienteId: cotizacion.clienteId,
            clienteNombre: cotizacion.clienteNombre,
            vehiculoId: cotizacion.vehiculoId,
            placa: cotizacion.placa,
            marca: cotizacion.marca,
            modelo: cotizacion.modelo,
            fechaApertura: ahora.toISOString(),
            fechaEstimadaEntrega: datos.fechaEstimadaEntrega,
            prioridad: datos.prioridad,
            estadoOrdenId: estadoInicial?.estadoOrdenId ?? 0,
            estado: estadoInicial?.nombre ?? ESTADO_INICIAL,
            observaciones: datos.observaciones?.trim() || null,
            servicios: (datos.servicios ?? []).map((linea, indice) => ({
                id: indice + 1,
                servicioId: linea.servicioId,
                nombre: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId)?.nombre ?? null,
                codigoInterno: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId)?.codigoInterno ?? null,
                cantidad: linea.cantidad,
                precioUnitario: linea.precioUnitario
            })),
            repuestos: (datos.repuestos ?? []).map((linea, indice) => ({
                id: indice + 1,
                productoId: linea.productoId,
                nombre: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.nombre ?? null,
                codigoInterno: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.codigoInterno ?? null,
                cantidad: linea.cantidad,
                precioUnitario: linea.precioUnitario
            })),
            /* Criterio 4: el primer registro del historial, que acá **sí** tiene tabla propia. */
            historial: [
                {
                    id: 1,
                    estadoOrdenId: estadoInicial?.estadoOrdenId ?? 0,
                    estado: estadoInicial?.nombre ?? ESTADO_INICIAL,
                    usuarioId: 0,
                    usuarioNombre: null,
                    fechaHora: ahora.toISOString(),
                    observaciones: 'Orden registrada.'
                }
            ]
        };

        ordenes = [...ordenes, nueva];

        return demora(nueva);
    },

    /** El catálogo del #71. En el mock los ids son sintéticos y no salen de acá. */
    async listarEstados() {
        return demora(ESTADOS_DE_ORDEN_MOCK);
    },

    /**
     * El historial con **anterior y nuevo** (#71, criterio 4). El anterior **se deriva** del orden de la
     * lista, igual que el `LAG` del procedimiento: guardarlo duplicado permitiría que se contradigan.
     */
    async listarHistorial(id: number) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        return demora(
            orden.historial.map((evento, indice) => ({
                id: evento.id,
                estadoOrdenId: evento.estadoOrdenId,
                estado: evento.estado,
                estadoAnterior: indice === 0 ? null : orden.historial[indice - 1].estado,
                usuarioId: evento.usuarioId,
                usuarioNombre: evento.usuarioNombre,
                fechaHora: evento.fechaHora,
                observaciones: evento.observaciones
            }))
        );
    },

    /**
     * Cambio de estado (#71, criterios 1, 2 y 5). **Las mismas reglas que
     * `sp_OrdenesTrabajo_CambiarEstado`**, y el mock no es más permisivo:
     *
     *   - observación obligatoria, con el literal del criterio 2;
     *   - la transición se valida contra **la misma tabla** que espeja la pantalla;
     *   - `'Aprobada'` y `'Entregada'` **se rechazan**: tienen su propia acción (#66 y #76);
     *   - se agrega el registro del historial.
     */
    async cambiarEstado(id: number, datos: CambioDeEstadoDeOrdenNuevo) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        if (!datos.observaciones?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_OBSERVACION_REQUERIDA);
        }

        const destino = ESTADOS_DE_ORDEN_MOCK.find((estado) => estado.estadoOrdenId === datos.estadoOrdenId);

        if (!destino) {
            throw new ErrorDeNegocio(MENSAJE_ESTADO_INEXISTENTE);
        }

        if (destino.nombre === 'Aprobada') {
            throw new ErrorDeNegocio('Para aprobar la orden use la acción de aprobar.');
        }

        if (destino.nombre === 'Entregada') {
            throw new ErrorDeNegocio('Para entregar el vehículo use la acción de registrar la entrega.');
        }

        if (!destinosDesde(orden.estado).includes(destino.nombre)) {
            throw new ErrorDeNegocio(MENSAJE_TRANSICION_INVALIDA);
        }

        const ahora = new Date();

        const actualizada: OrdenDeTrabajo = {
            ...orden,
            estadoOrdenId: destino.estadoOrdenId,
            estado: destino.nombre,
            historial: [
                ...orden.historial,
                {
                    id: orden.historial.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
                    estadoOrdenId: destino.estadoOrdenId,
                    estado: destino.nombre,
                    usuarioId: 0,
                    usuarioNombre: null,
                    fechaHora: ahora.toISOString(),
                    observaciones: datos.observaciones.trim()
                }
            ]
        };

        ordenes = ordenes.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
    }
};

export const ordenInexistente = () => new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);

/** Acceso al almacén para los tiquetes siguientes del módulo. */
export const almacenDeOrdenes = {
    leer: () => ordenes,
    escribir: (nuevas: OrdenDeTrabajo[]) => {
        ordenes = nuevas;
    }
};
