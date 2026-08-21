import { ActividadDeOrden, OrdenDeTrabajo, OrdenDeTrabajoNueva } from '@/types';
import { ErrorDeNegocio, OrdenesService } from '../contratos';
import { demora } from './almacen';
import { almacenDeCotizaciones } from './cotizacionesLocal';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import {
    ESTADOS_DE_ORDEN,
    ESTADO_INICIAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA,
    MENSAJE_FECHAS_INVERTIDAS,
    MENSAJE_HORAS_INVALIDAS,
    MENSAJE_NO_ASIGNADO,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_PRIORIDAD_INVALIDA,
    ESTADOS_DE_ACTIVIDAD,
    MENSAJE_ESTADO_ACTIVIDAD_INVALIDO,
    PRIORIDADES,
    siguienteCodigo,
    totalDeOrden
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
            /* #69: el total **se calcula**, igual que en la API. No hay columna que guardarlo. */
            total: null,
            totalManoObra: null,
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
            /* Una orden nace sin mecánicos: se asignan después (#67) y su actividad es el #69. */
            mecanicos: [],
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
     * Registro de actividad (#69, criterios 1 a 5). **Las mismas reglas que
     * `sp_EmpleadosXOrdenTrabajo_RegistrarActividad`**, y el mock no es más permisivo:
     *
     *   - la orden existe;
     *   - el mecánico **está asignado**, con el literal del criterio 5;
     *   - fin no anterior al inicio, y sólo cuando vienen las dos fechas;
     *   - horas mayores que cero;
     *   - `estadoActividad` dentro de la lista;
     *   - **actualiza** la asignación (§2.a) y **recalcula el total**.
     *
     * **Más pobre que la API y anotado**: el mock no tiene sesión con permisos, así que no puede
     * distinguir al mecánico del supervisor. Exige sólo que el mecánico esté asignado, que es la mitad
     * de la regla que sí puede sostener — y la que no depende de quién opera.
     */
    async registrarActividad(id: number, datos: ActividadDeOrden) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        const asignacion = orden.mecanicos.find((item) => item.empleadoId === datos.empleadoId);

        if (!asignacion) {
            throw new ErrorDeNegocio(MENSAJE_NO_ASIGNADO);
        }

        if (datos.fechaInicio && datos.fechaFin && datos.fechaFin < datos.fechaInicio) {
            throw new ErrorDeNegocio(MENSAJE_FECHAS_INVERTIDAS);
        }

        if (!(datos.horasTrabajadas > 0)) {
            throw new ErrorDeNegocio(MENSAJE_HORAS_INVALIDAS);
        }

        if (datos.estadoActividad && !ESTADOS_DE_ACTIVIDAD.some((item) => item.valor === datos.estadoActividad)) {
            throw new ErrorDeNegocio(MENSAJE_ESTADO_ACTIVIDAD_INVALIDO);
        }

        const mecanicos = orden.mecanicos.map((item) =>
            item.empleadoId === datos.empleadoId
                ? {
                      ...item,
                      actividad: datos.actividadRealizada.trim(),
                      /* `?? item.x`: una corrección de horas no borra la fecha que ya estaba. */
                      fechaInicio: datos.fechaInicio ?? item.fechaInicio,
                      fechaFin: datos.fechaFin ?? item.fechaFin,
                      horasTrabajadas: datos.horasTrabajadas,
                      costoHora: datos.costoHora,
                      estadoActividad: datos.estadoActividad ?? item.estadoActividad,
                      observaciones: datos.observaciones?.trim() || item.observaciones,
                      costoManoObra: datos.horasTrabajadas * datos.costoHora
                  }
                : item
        );

        const actualizada: OrdenDeTrabajo = {
            ...orden,
            mecanicos,
            total: totalDeOrden(orden.servicios, orden.repuestos, mecanicos),
            totalManoObra: mecanicos.reduce((suma, item) => suma + Number(item.horasTrabajadas ?? 0) * Number(item.costoHora ?? 0), 0) || null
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
