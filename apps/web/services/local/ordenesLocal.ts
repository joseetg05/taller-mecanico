import {
    ActividadDeOrden,
    MecanicoDeOrden,
    OrdenDeTrabajo,
    OrdenDeTrabajoNueva,
    LineaDeRepuestoNueva,
    LineaDeServicioNueva,
    RepuestoDeOrden,
    ServicioDeOrden,
    CambioDeEstadoDeOrdenNuevo,
    PaginaDeOrdenes
} from '@/types';
import { ErrorDeNegocio, OrdenesService } from '../contratos';
import { demora, leerEmpleados } from './almacen';
import { almacenDeCotizaciones } from './cotizacionesLocal';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { esMecanico } from '../../data/empleados';
import {
    CONFIRMAR_RETIRO_CON_ACTIVIDAD,
    costoDeManoObra,
    destinosDesde,
    esAsignacionVigente,
    ESTADO_ACTIVIDAD_RETIRADO,
    ESTADO_APROBADA,
    ESTADO_INICIAL,
    ESTADOS_DE_ACTIVIDAD,
    ESTADOS_DE_ORDEN,
    ESTADOS_DE_ORDEN_MOCK,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CANTIDAD_INVALIDA,
    MENSAJE_COTIZACION_REQUERIDA_POR_ESQUEMA,
    MENSAJE_EMPLEADO_INACTIVO,
    MENSAJE_ESTADO_ACTIVIDAD_INVALIDO,
    MENSAJE_ESTADO_INEXISTENTE,
    MENSAJE_ESTADO_NO_APROBABLE,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_FECHA_FIN_REQUERIDA,
    MENSAJE_FECHAS_INVERTIDAS,
    MENSAJE_HORAS_INVALIDAS,
    MENSAJE_LINEA_INVALIDA,
    MENSAJE_MECANICO_NO_ASIGNADO,
    MENSAJE_NO_ASIGNADO,
    MENSAJE_OBSERVACION_REQUERIDA,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_ORDEN_NO_ASIGNABLE,
    MENSAJE_ORDEN_NO_EDITABLE,
    MENSAJE_PRIORIDAD_INVALIDA,
    MENSAJE_TRANSICION_INVALIDA,
    PRIORIDADES,
    sePuedeAprobar,
    sePuedeEditarLineas,
    sePuedenCambiarAsignaciones,
    siguienteCodigo,
    tieneActividad,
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

        /* #72: **por asignación**, igual que el `EXISTS` del procedimiento. */
        if (filtros.empleadoId) {
            resultado = resultado.filter((item) => item.mecanicos.some((mecanico) => mecanico.empleadoId === filtros.empleadoId));
        }

        /*
         * Los días llegan como `yyyy-mm-dd` en hora del taller. **Más pobre que la API y anotado**: el
         * mock compara con la hora local del navegador en vez de traducir el borde con `AT TIME ZONE`,
         * así que en un navegador con otra zona el borde del día puede correrse. No es más permisivo:
         * el rango sigue siendo el mismo intervalo cerrado.
         */
        if (filtros.desde) {
            const inicio = new Date(`${filtros.desde}T00:00:00`);
            resultado = resultado.filter((item) => new Date(item.fechaApertura ?? 0) >= inicio);
        }

        if (filtros.hasta) {
            /* El día `hasta` es **inclusivo**, con la misma convención que el procedimiento. */
            const limite = new Date(`${filtros.hasta}T00:00:00`);
            limite.setDate(limite.getDate() + 1);

            resultado = resultado.filter((item) => new Date(item.fechaApertura ?? 0) < limite);
        }

        resultado.sort((a, b) => (b.fechaApertura ?? '').localeCompare(a.fechaApertura ?? ''));

        return demora(resultado);
    },

    /** #292: mismo filtrado de `listar`, más búsqueda, orden y paginación en memoria. */
    async listarPaginado(filtros = {}): Promise<PaginaDeOrdenes> {
        const base = await ordenesLocal.listar(filtros);
        let resultado = base;

        if (filtros.busqueda?.trim()) {
            const texto = filtros.busqueda.trim().toLowerCase();
            resultado = resultado.filter((item) =>
                [item.codigo, item.clienteNombre, item.placa, item.codigoCotizacion, item.estado, item.prioridad]
                    .filter((campo): campo is string => Boolean(campo))
                    .some((campo) => campo.toLowerCase().includes(texto))
            );
        }

        const pagina = filtros.pagina ?? 1;
        const tamanioPagina = filtros.tamanioPagina ?? 25;
        const inicio = (pagina - 1) * tamanioPagina;

        return demora({
            items: resultado.slice(inicio, inicio + tamanioPagina),
            total: resultado.length,
            pagina,
            tamanioPagina
        });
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
            /* #68: el total **se calcula**, igual que en la API. Ver `totalDeOrden`. */
            /*
             * #69 y #72: el total **se calcula** —incluida la mano de obra— y la marca de atrasada
             * también: una orden recién creada no está atrasada y nace sin mecánicos, así que la lista
             * muestra «Sin asignar».
             */
            total: totalDeOrden(datos.servicios ?? [], datos.repuestos ?? [], []),
            totalManoObra: null,
            estaAtrasada: false,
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
                /* #68 y #70: la existencia de la semilla del mock, la misma que ven el desplegable y el aviso del #55. */
                existencia: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.existenciaDisponible ?? null,
                existenciaMinima: null,
                bajoMinimo: false,
                consumido: false
            })),
            /* #67: una orden nace sin mecánicos; se asignan después, desde el detalle. */
            mecanicos: [],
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

        ordenes = [...ordenes, conTotal(nueva)];

        return demora(conTotal(nueva));
    },

    /**
     * Aprobación (#66). **Las mismas reglas que `sp_OrdenesTrabajo_Aprobar`**, y el mock no es más
     * permisivo:
     *
     *   - la orden tiene que existir;
     *   - sólo se aprueba desde `'Registrada'` o `'Pendiente de aprobación'` (§2.a), con el literal
     *     del criterio 3 para todo lo demás — **aprobar dos veces cae acá**;
     *   - el estado pasa a `'Aprobada'` y **se agrega el registro del historial**, que es el dato del
     *     criterio 4.
     *
     * Más pobre que la API en una cosa, y anotado: el mock no tiene bitácora ni usuario de sesión, así
     * que el registro del historial va con `usuarioId: 0`, igual que el que escribe el alta.
     */
    async aprobar(id: number) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        if (!sePuedeAprobar(orden.estado)) {
            throw new ErrorDeNegocio(MENSAJE_ESTADO_NO_APROBABLE);
        }

        const aprobado = ESTADOS_DE_ORDEN_MOCK.find((estado) => estado.nombre === ESTADO_APROBADA);
        const ahora = new Date();

        const actualizada: OrdenDeTrabajo = {
            ...orden,
            estadoOrdenId: aprobado?.estadoOrdenId ?? orden.estadoOrdenId,
            estado: aprobado?.nombre ?? ESTADO_APROBADA,
            historial: [
                ...orden.historial,
                {
                    id: orden.historial.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
                    estadoOrdenId: aprobado?.estadoOrdenId ?? orden.estadoOrdenId,
                    estado: aprobado?.nombre ?? ESTADO_APROBADA,
                    usuarioId: 0,
                    usuarioNombre: null,
                    fechaHora: ahora.toISOString(),
                    observaciones: 'Orden aprobada.'
                }
            ]
        };

        ordenes = ordenes.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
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

    /** El catálogo del #71. En el mock los ids son sintéticos y no salen de acá. */
    async listarEstados() {
        return demora(ESTADOS_DE_ORDEN_MOCK);
    },

    /**
     * El historial con **anterior y nuevo** (#71, criterio 4). El anterior **se deriva** del orden de la
     * lista, igual que el `LAG` del procedimiento: guardarlo duplicado permitiría que se contradigan.
     */
    /**
     * El desplegable del criterio 1 del #67.
     *
     * Filtra por **puesto de mecánico** (alineación con el esquema oficial, fase 2): antes filtraba por
     * `especialidad`, columna que ya no existe. `esMecanico` es la misma función que usa la pantalla de
     * empleados, para que los dos desplegables del sistema no muestren gente distinta.
     */
    async listarMecanicosAsignables(ordenTrabajoId?: number) {
        const asignados = new Set(
            (ordenes.find((item) => item.id === ordenTrabajoId)?.mecanicos ?? []).filter((item) => esAsignacionVigente(item.estadoActividad)).map((item) => item.empleadoId)
        );

        return demora(
            leerEmpleados()
                .filter((empleado) => empleado.activo && esMecanico(empleado))
                .map((empleado) => ({
                    empleadoId: empleado.id,
                    nombre: empleado.nombre,
                    puesto: empleado.puesto ?? null,
                    asignado: asignados.has(empleado.id)
                }))
        );
    },

    /**
     * Asignación (#67, criterios 1, 2 y 4). **Aditiva y sin duplicar**, como
     * `sp_EmpleadosXOrdenTrabajo_Asignar`: un empleado inactivo rechaza toda la petición, y una
     * asignación retirada se **reactiva** en vez de agregar una segunda fila del mismo mecánico.
     */
    async asignarMecanicos(id: number, empleadoIds: number[]) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        if (!sePuedenCambiarAsignaciones(orden.estado)) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_NO_ASIGNABLE);
        }

        const empleados = leerEmpleados();
        const pedidos = Array.from(new Set(empleadoIds));

        if (pedidos.some((empleadoId) => !empleados.some((empleado) => empleado.id === empleadoId && empleado.activo))) {
            throw new ErrorDeNegocio(MENSAJE_EMPLEADO_INACTIVO);
        }

        let siguienteId = orden.mecanicos.reduce((maximo, item) => Math.max(maximo, item.id), 0);

        const mecanicos: MecanicoDeOrden[] = orden.mecanicos.map((item) =>
            pedidos.includes(item.empleadoId) && !esAsignacionVigente(item.estadoActividad) ? { ...item, estadoActividad: null } : item
        );

        for (const empleadoId of pedidos) {
            if (mecanicos.some((item) => item.empleadoId === empleadoId)) {
                continue;
            }

            siguienteId += 1;

            mecanicos.push({
                id: siguienteId,
                empleadoId,
                nombre: empleados.find((empleado) => empleado.id === empleadoId)?.nombre ?? '',
                puesto: empleados.find((empleado) => empleado.id === empleadoId)?.puesto ?? null,
                actividad: null,
                fechaInicio: null,
                fechaFin: null,
                horasTrabajadas: null,
                costoHora: null,
                estadoActividad: null,
                observaciones: null,
                costoManoObra: null
            });
        }

        const actualizada: OrdenDeTrabajo = { ...orden, mecanicos };
        ordenes = ordenes.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
    },

    /**
     * Retiro (#67, criterios 3 y 4). La confirmación **es un parámetro**, no una decisión de la
     * pantalla: sin ella, una asignación con actividad se rechaza con el literal del criterio.
     *
     * Y con ella **no borra**: marca `'Retirado'`, porque las horas y su costo son plata que el #69
     * suma al total de la orden (§2.c).
     */
    async quitarMecanico(id: number, empleadoId: number, confirmado = false) {
        const orden = ordenes.find((item) => item.id === id);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        if (!sePuedenCambiarAsignaciones(orden.estado)) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_NO_ASIGNABLE);
        }

        const asignacion = orden.mecanicos.find((item) => item.empleadoId === empleadoId && esAsignacionVigente(item.estadoActividad));

        if (!asignacion) {
            throw new ErrorDeNegocio(MENSAJE_MECANICO_NO_ASIGNADO);
        }

        const conActividad = tieneActividad(asignacion);

        if (conActividad && !confirmado) {
            throw new ErrorDeNegocio(CONFIRMAR_RETIRO_CON_ACTIVIDAD);
        }

        const mecanicos = conActividad
            ? orden.mecanicos.map((item) => (item.id === asignacion.id ? { ...item, estadoActividad: ESTADO_ACTIVIDAD_RETIRADO } : item))
            : orden.mecanicos.filter((item) => item.id !== asignacion.id);

        const actualizada: OrdenDeTrabajo = { ...orden, mecanicos };
        ordenes = ordenes.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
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

        /* La misma regla que el procedimiento: `'Finalizada'` sin fecha de fin bloquearía la entrega (#77). */
        if (datos.estadoActividad === 'Finalizada' && !datos.fechaFin && !asignacion.fechaFin) {
            throw new ErrorDeNegocio(MENSAJE_FECHA_FIN_REQUERIDA);
        }

        const mecanicos = orden.mecanicos.map((item) =>
            item.empleadoId === datos.empleadoId
                ? {
                      ...item,
                      actividad: datos.actividadRealizada.trim(),
                      /* `?? item.x`: una corrección de horas no borra la fecha que ya estaba. */
                      fechaInicio: datos.fechaInicio ?? item.fechaInicio,
                      fechaFin: [datos.fechaFin, item.fechaFin].filter(Boolean).sort().pop() ?? null,
                      /* Las horas **suman**, como en el procedimiento: reemplazarlas borraba la jornada anterior. */
                      horasTrabajadas: Number(item.horasTrabajadas ?? 0) + datos.horasTrabajadas,
                      costoHora: datos.costoHora,
                      estadoActividad: datos.estadoActividad ?? item.estadoActividad,
                      observaciones: datos.observaciones?.trim() || item.observaciones,
                      costoManoObra: (Number(item.horasTrabajadas ?? 0) + datos.horasTrabajadas) * datos.costoHora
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
                      existencia: catalogo.existenciaDisponible,
                      /* #70: una línea recién agregada no está consumida ni tiene mínimo cargado. */
                      existenciaMinima: null,
                      bajoMinimo: false,
                      consumido: false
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
    /*
     * El mock **ignora la bodega**: su semilla tiene una existencia por producto, sin desglose por
     * bodega. Es más pobre que la API y nunca más permisivo, que es la regla del mock (§6.2 de la
     * guía): las validaciones de existencia siguen siendo las mismas.
     */
    async consumirRepuestos(id: number, _bodegaId?: number) {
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

/**
 * El total recalculado, con la misma fórmula que la API.
 *
 * Desde el #69 **incluye la mano de obra**: si el mock sumara sólo líneas, mostraría un número
 * distinto al de la API en la misma orden.
 */
const conTotal = (orden: OrdenDeTrabajo): OrdenDeTrabajo => ({
    ...orden,
    total: totalDeOrden(orden.servicios, orden.repuestos, orden.mecanicos),
    totalManoObra: orden.mecanicos.reduce((suma, item) => suma + costoDeManoObra(item), 0) || null
});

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
