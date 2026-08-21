import { OrdenDeTrabajo, OrdenDeTrabajoNueva } from '@/types';
import { ErrorDeNegocio, OrdenesService } from '../contratos';
import { demora } from './almacen';
import { almacenDeCotizaciones } from './cotizacionesLocal';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import {
    ESTADOS_DE_ORDEN,
    ESTADO_INICIAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_PRIORIDAD_INVALIDA,
    PRIORIDADES,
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

        const estadoInicial = ESTADOS_DE_ORDEN.find((estado) => estado.nombre === ESTADO_INICIAL);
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
            estadoOrdenId: estadoInicial?.id ?? 1,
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
                precioUnitario: linea.precioUnitario,
                /* #70: la existencia de la semilla del mock, la misma que ve el aviso del #55. */
                existencia: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.existenciaDisponible ?? null,
                existenciaMinima: null,
                bajoMinimo: false,
                consumido: false
            })),
            /* Criterio 4: el primer registro del historial, que acá **sí** tiene tabla propia. */
            historial: [
                {
                    id: 1,
                    estadoOrdenId: estadoInicial?.id ?? 1,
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

    /**
     * Consumo de repuestos (#70, criterios 1 a 4). **Las mismas reglas que
     * `sp_OrdenesTrabajo_ConsumirRepuestos`**, y el mock no es más permisivo:
     *
     *   - sólo descuenta **las líneas que faltan** (`consumido`), así que consumir dos veces no
     *     descuenta dos veces;
     *   - si la existencia no alcanza, **rechaza** con el literal del criterio 2;
     *   - marca la línea como consumida y baja la existencia visible.
     *
     * **Más pobre que la API en tres cosas, y anotado**: no hay tabla de movimientos —así que no queda
     * rastro con existencia anterior y posterior—, no conoce los permisos de la sesión —así que
     * **nunca autoriza** consumir por encima de la existencia, que es lo más estricto— y la existencia
     * baja sólo en la orden abierta, no en la semilla compartida.
     */
    async consumirRepuestos(id: number) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        const pendientes = orden.repuestos.filter((linea) => !linea.consumido);

        if (pendientes.length === 0) {
            /* Nada que consumir **no es un error**: el segundo clic no debe parecer una falla. */
            return demora(orden);
        }

        if (pendientes.some((linea) => Number(linea.cantidad ?? 0) > Number(linea.existencia ?? 0))) {
            throw new ErrorDeNegocio(MENSAJE_EXISTENCIA_INSUFICIENTE);
        }

        const repuestos = orden.repuestos.map((linea) => {
            if (linea.consumido) {
                return linea;
            }

            const existencia = Number(linea.existencia ?? 0) - Number(linea.cantidad ?? 0);

            return {
                ...linea,
                existencia,
                consumido: true,
                bajoMinimo: existencia <= Number(linea.existenciaMinima ?? 0)
            };
        });

        const actualizada: OrdenDeTrabajo = { ...orden, repuestos };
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
