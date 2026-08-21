import { LineaDeRepuestoNueva, LineaDeServicioNueva, OrdenDeTrabajo, OrdenDeTrabajoNueva, RepuestoDeOrden, ServicioDeOrden } from '@/types';
import { ErrorDeNegocio, OrdenesService } from '../contratos';
import { demora } from './almacen';
import { almacenDeCotizaciones } from './cotizacionesLocal';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import {
    ESTADOS_DE_ORDEN,
    ESTADO_INICIAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA,
    MENSAJE_CANTIDAD_INVALIDA,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_LINEA_INVALIDA,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_ORDEN_NO_EDITABLE,
    MENSAJE_PRIORIDAD_INVALIDA,
    PRIORIDADES,
    sePuedeEditarLineas,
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
            /* #68: el total **se calcula**, igual que en la API. Ver `totalDeOrden`. */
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
                precioUnitario: linea.precioUnitario,
                /* #68, criterio 2: la existencia de la semilla, la misma que ve el desplegable. */
                existencia: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.existenciaDisponible ?? null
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

        ordenes = [...ordenes, conTotal(nueva)];

        return demora(conTotal(nueva));
    },

    /**
     * Los dos desplegables del detalle (#68, criterios 1 y 2).
     *
     * La existencia sale de la semilla del mock, que ya la traía para el aviso del #55: es la misma
     * fuente y por eso los dos avisos dicen lo mismo.
     */
    async listarCatalogoDeLineas() {
        return demora({
            servicios: CATALOGOS_DE_DIAGNOSTICOS.servicios.map((item) => ({
                servicioId: item.id,
                codigoInterno: item.codigoInterno,
                nombre: item.nombre,
                precio: item.precioBase
            })),
            productos: CATALOGOS_DE_DIAGNOSTICOS.repuestos.map((item) => ({
                productoId: item.id,
                codigoInterno: item.codigoInterno,
                nombre: item.nombre,
                precio: item.precioVenta,
                existencia: item.existenciaDisponible
            }))
        });
    },

    /**
     * Criterios 1, 3 y 5 del #68. **El precio lo pone el mock**, igual que la API lo pone el
     * procedimiento: `LineaDeServicioNueva` no tiene campo de precio, así que la pantalla no puede
     * fijarlo ni acá ni allá.
     */
    async agregarServicio(id: number, linea: LineaDeServicioNueva) {
        const orden = ordenEditable(id);

        if (!(linea.cantidad > 0)) {
            throw new ErrorDeNegocio(MENSAJE_CANTIDAD_INVALIDA);
        }

        const catalogo = CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId);

        if (!catalogo) {
            throw new ErrorDeNegocio('El servicio seleccionado no existe o está inactivo.');
        }

        const existente = orden.servicios.find((item) => item.servicioId === linea.servicioId);

        /* Suma la cantidad y **conserva el precio de la primera vez**, como el procedimiento. */
        const servicios: ServicioDeOrden[] = existente
            ? orden.servicios.map((item) => (item.servicioId === linea.servicioId ? { ...item, cantidad: (item.cantidad ?? 0) + linea.cantidad } : item))
            : [
                  ...orden.servicios,
                  {
                      id: orden.servicios.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
                      servicioId: linea.servicioId,
                      nombre: catalogo.nombre,
                      codigoInterno: catalogo.codigoInterno,
                      cantidad: linea.cantidad,
                      precioUnitario: catalogo.precioBase
                  }
              ];

        return demora(guardar({ ...orden, servicios }));
    },

    /**
     * Criterios 2, 3, 4 y 5 del #68.
     *
     * **Más pobre que la API y anotado**: el mock no conoce los permisos de la sesión, así que **no
     * puede autorizar el excedente**. Rechaza siempre por encima de la existencia, que es lo más
     * estricto —nunca más permisivo que la API— y deja el caso autorizado para la prueba contra la
     * base.
     *
     * Compara contra **lo que quedaría en la orden**, no contra la cantidad de la petición: pedir 5
     * tres veces son 15 unidades.
     */
    async agregarRepuesto(id: number, linea: LineaDeRepuestoNueva) {
        const orden = ordenEditable(id);

        if (!(linea.cantidad > 0)) {
            throw new ErrorDeNegocio(MENSAJE_CANTIDAD_INVALIDA);
        }

        const catalogo = CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId);

        if (!catalogo) {
            throw new ErrorDeNegocio('El producto seleccionado no existe o está inactivo.');
        }

        const yaEnLaOrden = orden.repuestos.filter((item) => item.productoId === linea.productoId).reduce((suma, item) => suma + (item.cantidad ?? 0), 0);

        if (yaEnLaOrden + linea.cantidad > catalogo.existenciaDisponible) {
            throw new ErrorDeNegocio(MENSAJE_EXISTENCIA_INSUFICIENTE);
        }

        const existente = orden.repuestos.find((item) => item.productoId === linea.productoId);

        const repuestos: RepuestoDeOrden[] = existente
            ? orden.repuestos.map((item) => (item.productoId === linea.productoId ? { ...item, cantidad: (item.cantidad ?? 0) + linea.cantidad } : item))
            : [
                  ...orden.repuestos,
                  {
                      id: orden.repuestos.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
                      productoId: linea.productoId,
                      nombre: catalogo.nombre,
                      codigoInterno: catalogo.codigoInterno,
                      cantidad: linea.cantidad,
                      precioUnitario: catalogo.precioVenta,
                      existencia: catalogo.existenciaDisponible
                  }
              ];

        /* **No toca la existencia de la semilla**: descontar es el #70, igual que en la API. */
        return demora(guardar({ ...orden, repuestos }));
    },

    async quitarServicio(id: number, lineaId: number) {
        const orden = ordenEditable(id);

        if (!orden.servicios.some((item) => item.id === lineaId)) {
            throw new ErrorDeNegocio(MENSAJE_LINEA_INVALIDA);
        }

        return demora(guardar({ ...orden, servicios: orden.servicios.filter((item) => item.id !== lineaId) }));
    },

    async quitarRepuesto(id: number, lineaId: number) {
        const orden = ordenEditable(id);

        if (!orden.repuestos.some((item) => item.id === lineaId)) {
            throw new ErrorDeNegocio(MENSAJE_LINEA_INVALIDA);
        }

        return demora(guardar({ ...orden, repuestos: orden.repuestos.filter((item) => item.id !== lineaId) }));
    }
};

/** El total recalculado, con la misma fórmula que la API (#68, criterio 5). */
const conTotal = (orden: OrdenDeTrabajo): OrdenDeTrabajo => ({ ...orden, total: totalDeOrden(orden.servicios, orden.repuestos) });

/** La orden que existe y admite cambios de línea, o el error que corresponde. */
function ordenEditable(id: number): OrdenDeTrabajo {
    const orden = ordenes.find((item) => item.id === id);

    if (!orden) {
        throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
    }

    if (!sePuedeEditarLineas(orden.estado)) {
        throw new ErrorDeNegocio(MENSAJE_ORDEN_NO_EDITABLE);
    }

    return orden;
}

function guardar(orden: OrdenDeTrabajo): OrdenDeTrabajo {
    const actualizada = conTotal(orden);
    ordenes = ordenes.map((item) => (item.id === actualizada.id ? actualizada : item));

    return actualizada;
}

export const ordenInexistente = () => new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);

/** Acceso al almacén para los tiquetes siguientes del módulo. */
export const almacenDeOrdenes = {
    leer: () => ordenes,
    escribir: (nuevas: OrdenDeTrabajo[]) => {
        ordenes = nuevas;
    }
};
