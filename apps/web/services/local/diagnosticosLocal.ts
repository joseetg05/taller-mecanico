import { Diagnostico, DiagnosticoNuevo, EventoDeDiagnostico, PaginaDeDiagnosticos } from '@/types';
import { DiagnosticosService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { ESTADO_INICIAL, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_DIAGNOSTICO_INEXISTENTE, MENSAJE_NO_MODIFICABLE, MENSAJE_MOTIVO_DE_RECHAZO_REQUERIDO, MENSAJE_SOLO_FINALIZADO, esAprobable, esEditable, esRechazable, transicionesDe } from '../../data/diagnosticos';
import { almacenDeRecepciones } from './recepcionesLocal';

/**
 * Diagnósticos en memoria del módulo. Arranca **vacío**: un diagnóstico cuelga de una recepción, y
 * en el mock las recepciones también arrancan vacías.
 */
let diagnosticos: Diagnostico[] = [];

export const diagnosticosLocal: DiagnosticosService = {
    /*
     * En el mock los estados son los de la semilla del front, que es la única fuente que hay: no
     * hay base. Contra la API vienen de `EstadosDiagnosticos` con sus ids reales.
     */
    async listarEstadosDeDiagnostico() {
        return CATALOGOS_DE_DIAGNOSTICOS.estados.map((estado) => ({ ...estado }));
    },

    async listar(filtros = {}) {
        let resultado = [...diagnosticos];

        if (filtros.recepcionId) {
            resultado = resultado.filter((item) => item.recepcionId === filtros.recepcionId);
        }

        if (filtros.estadoDiagnosticoId) {
            resultado = resultado.filter((item) => item.estadoDiagnosticoId === filtros.estadoDiagnosticoId);
        }

        if (filtros.vehiculoId) {
            resultado = resultado.filter((item) => item.vehiculoId === filtros.vehiculoId);
        }

        if (filtros.desde) {
            resultado = resultado.filter((item) => (item.fechaHora ?? '') >= filtros.desde!);
        }

        if (filtros.hasta) {
            resultado = resultado.filter((item) => (item.fechaHora ?? '') < filtros.hasta!);
        }

        /*
         * #59, criterio 2: **el responsable o cualquiera de los asignados**, igual que el
         * procedimiento. Filtrar sólo por el responsable dejaría afuera los diagnósticos que el
         * mecánico trabajó sin serlo.
         */
        if (filtros.empleadoId) {
            resultado = resultado.filter(
                (item) => item.empleadoResponsableId === filtros.empleadoId || item.mecanicos.some((mecanico) => mecanico.id === filtros.empleadoId)
            );
        }

        resultado.sort((a, b) => (b.fechaHora ?? '').localeCompare(a.fechaHora ?? ''));

        return demora(resultado);
    },

    /** #292: mismo filtrado de `listar`, más búsqueda, orden y paginación en memoria. */
    async listarPaginado(filtros = {}): Promise<PaginaDeDiagnosticos> {
        const base = await diagnosticosLocal.listar(filtros);
        let resultado = base;

        if (filtros.busqueda?.trim()) {
            const texto = filtros.busqueda.trim().toLowerCase();
            resultado = resultado.filter((item) =>
                [item.codigoRecepcion, item.clienteNombre, item.placa, item.empleadoResponsableNombre, item.problemasEncontrados, item.estado]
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
        return demora(diagnosticos.find((item) => item.id === id) ?? null);
    },

    /**
     * Las mismas reglas que `sp_Diagnosticos_Insertar`, y **el mock no es más permisivo**: los dos
     * obligatorios del criterio 5, el estado inicial fijo, la suma de cantidades del mismo repuesto,
     * el descarte de servicios duplicados **y el responsable agregado a la lista de mecánicos**.
     *
     * Y como en la API, **los precios se resuelven del catálogo**, no se guardan: es lo que hace que
     * el criterio 2 y el 3 se vean igual en los dos modos, con la misma limitación.
     */
    async crear(datos: DiagnosticoNuevo) {
        if (!datos.recepcionId || !datos.empleadoResponsableId || !datos.problemasEncontrados?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        const recepcion = almacenDeRecepciones.leer().find((item) => item.id === datos.recepcionId);

        if (!recepcion) {
            throw new ErrorDeNegocio('La recepción no existe.');
        }

        const estadoInicial = CATALOGOS_DE_DIAGNOSTICOS.estados.find((estado) => estado.nombre === ESTADO_INICIAL);

        /* Servicios: sin duplicados, porque la tabla puente no tiene clave propia. */
        const idsDeServicios = Array.from(new Set((datos.servicios ?? []).map((item) => item.servicioId)));
        const servicios = idsDeServicios
            .map((id) => CATALOGOS_DE_DIAGNOSTICOS.servicios.find((servicio) => servicio.id === id))
            .filter((servicio): servicio is (typeof CATALOGOS_DE_DIAGNOSTICOS.servicios)[number] => Boolean(servicio))
            .map((servicio) => ({ id: servicio.id, nombre: servicio.nombre, codigoInterno: servicio.codigoInterno, precioVigente: servicio.precioBase }));

        /* Repuestos: las cantidades del mismo producto se **suman**, igual que el procedimiento. */
        const cantidades = new Map<number, number>();

        for (const linea of datos.repuestos ?? []) {
            if (linea.cantidad > 0) {
                cantidades.set(linea.productoId, (cantidades.get(linea.productoId) ?? 0) + linea.cantidad);
            }
        }

        const repuestos = Array.from(cantidades.entries())
            .map(([id, cantidad]) => {
                const producto = CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === id);

                return producto
                    ? {
                          id: producto.id,
                          nombre: producto.nombre,
                          codigoInterno: producto.codigoInterno,
                          cantidad,
                          precioVigente: producto.precioVenta,
                          existenciaDisponible: producto.existenciaDisponible
                      }
                    : null;
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);

        /* Criterio 4: los mecánicos **más el responsable**, sin duplicar. */
        const idsDeMecanicos = Array.from(new Set([datos.empleadoResponsableId, ...(datos.mecanicos ?? []).map((item) => item.empleadoId)]));
        const mecanicos = idsDeMecanicos
            .map((id) => CATALOGOS_DE_DIAGNOSTICOS.mecanicos.find((mecanico) => mecanico.id === id))
            .filter((mecanico): mecanico is (typeof CATALOGOS_DE_DIAGNOSTICOS.mecanicos)[number] => Boolean(mecanico))
            .map((mecanico) => ({ id: mecanico.id, nombre: mecanico.nombre, puesto: mecanico.puesto }));

        const nuevo: Diagnostico = {
            id: diagnosticos.reduce((max, item) => Math.max(max, item.id), 0) + 1,
            recepcionId: datos.recepcionId,
            codigoRecepcion: recepcion.codigo,
            clienteId: recepcion.clienteId,
            clienteNombre: recepcion.clienteNombre,
            vehiculoId: recepcion.vehiculoId,
            placa: recepcion.placa,
            marca: recepcion.marca,
            modelo: recepcion.modelo,
            empleadoResponsableId: datos.empleadoResponsableId,
            empleadoResponsableNombre: mecanicos.find((mecanico) => mecanico.id === datos.empleadoResponsableId)?.nombre ?? null,
            fechaHora: datos.fechaHora ?? new Date().toISOString(),
            problemasEncontrados: datos.problemasEncontrados.trim(),
            pruebasRealizadas: datos.pruebasRealizadas?.trim() || null,
            posiblesCausas: datos.posiblesCausas?.trim() || null,
            recomendaciones: datos.recomendaciones?.trim() || null,
            manoObraEstimadaHoras: datos.manoObraEstimadaHoras ?? null,
            tiempoEstimadoReparacion: datos.tiempoEstimadoReparacion?.trim() || null,
            costoEstimado: datos.costoEstimado ?? null,
            // Criterio 5: el estado lo fija el sistema, no el formulario.
            estadoDiagnosticoId: estadoInicial?.id ?? 1,
            estado: ESTADO_INICIAL,
            servicios,
            repuestos,
            mecanicos
        };

        diagnosticos = [...diagnosticos, nuevo];

        return demora(nuevo);
    },

    /**
     * Edición (#56). Replica la regla de los criterios 1 y 2: **el estado decide si se puede
     * editar**, y un diagnóstico aprobado o rechazado se rechaza con el literal exacto.
     *
     * Las tres listas: `undefined` las deja, un arreglo las **reemplaza entero** —incluido `[]`—.
     * Y el responsable siempre queda en la lista de mecánicos, igual que el procedimiento.
     */
    async actualizar(id, cambios) {
        const actual = diagnosticos.find((item) => item.id === id);

        if (!actual) {
            throw diagnosticoInexistente();
        }

        if (!esEditable(actual.estado)) {
            throw new ErrorDeNegocio(MENSAJE_NO_MODIFICABLE);
        }

        const texto = (nuevo: string | undefined, previo: string | null): string | null => (nuevo === undefined ? previo : nuevo.trim() || null);

        const servicios =
            cambios.servicios === undefined
                ? actual.servicios
                : Array.from(new Set(cambios.servicios.map((item) => item.servicioId)))
                      .map((servicioId) => CATALOGOS_DE_DIAGNOSTICOS.servicios.find((servicio) => servicio.id === servicioId))
                      .filter((servicio): servicio is (typeof CATALOGOS_DE_DIAGNOSTICOS.servicios)[number] => Boolean(servicio))
                      .map((servicio) => ({ id: servicio.id, nombre: servicio.nombre, codigoInterno: servicio.codigoInterno, precioVigente: servicio.precioBase }));

        let repuestos = actual.repuestos;

        if (cambios.repuestos !== undefined) {
            const cantidades = new Map<number, number>();

            for (const linea of cambios.repuestos) {
                if (linea.cantidad > 0) {
                    cantidades.set(linea.productoId, (cantidades.get(linea.productoId) ?? 0) + linea.cantidad);
                }
            }

            repuestos = Array.from(cantidades.entries())
                .map(([productoId, cantidad]) => {
                    const producto = CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === productoId);

                    return producto
                        ? {
                              id: producto.id,
                              nombre: producto.nombre,
                              codigoInterno: producto.codigoInterno,
                              cantidad,
                              precioVigente: producto.precioVenta,
                              existenciaDisponible: producto.existenciaDisponible
                          }
                        : null;
                })
                .filter((item): item is NonNullable<typeof item> => item !== null);
        }

        const responsableId = cambios.empleadoResponsableId ?? actual.empleadoResponsableId;

        const mecanicos =
            cambios.mecanicos === undefined
                ? actual.mecanicos
                : Array.from(new Set([responsableId, ...cambios.mecanicos.map((item) => item.empleadoId)]))
                      .map((empleadoId) => CATALOGOS_DE_DIAGNOSTICOS.mecanicos.find((mecanico) => mecanico.id === empleadoId))
                      .filter((mecanico): mecanico is (typeof CATALOGOS_DE_DIAGNOSTICOS.mecanicos)[number] => Boolean(mecanico))
                      .map((mecanico) => ({ id: mecanico.id, nombre: mecanico.nombre, puesto: mecanico.puesto }));

        const fusionado: Diagnostico = {
            ...actual,
            empleadoResponsableId: responsableId,
            empleadoResponsableNombre: mecanicos.find((mecanico) => mecanico.id === responsableId)?.nombre ?? actual.empleadoResponsableNombre,
            problemasEncontrados: cambios.problemasEncontrados?.trim() ?? actual.problemasEncontrados,
            pruebasRealizadas: texto(cambios.pruebasRealizadas, actual.pruebasRealizadas),
            posiblesCausas: texto(cambios.posiblesCausas, actual.posiblesCausas),
            recomendaciones: texto(cambios.recomendaciones, actual.recomendaciones),
            manoObraEstimadaHoras: cambios.manoObraEstimadaHoras ?? actual.manoObraEstimadaHoras,
            tiempoEstimadoReparacion: texto(cambios.tiempoEstimadoReparacion, actual.tiempoEstimadoReparacion),
            costoEstimado: cambios.costoEstimado ?? actual.costoEstimado,
            servicios,
            repuestos,
            mecanicos
        };

        diagnosticos = diagnosticos.map((item) => (item.id === id ? fusionado : item));
        registrar(id, 'Modificación de diagnóstico', `Diagnóstico de ${fusionado.codigoRecepcion} modificado.`);

        return demora(fusionado);
    },

    /**
     * Cambio de estado (#56, criterios 3 y 4). Replica la máquina completa, **incluido el rechazo de
     * `'Aprobado'` y `'Rechazado por el cliente'`**: esos dos tienen su propio proceso (#57 y #58).
     */
    async cambiarEstado(id, estadoDiagnosticoId) {
        const actual = diagnosticos.find((item) => item.id === id);

        if (!actual) {
            throw diagnosticoInexistente();
        }

        const nuevo = CATALOGOS_DE_DIAGNOSTICOS.estados.find((estado) => estado.id === estadoDiagnosticoId);

        if (!nuevo) {
            throw new ErrorDeNegocio('El estado de diagnóstico seleccionado no existe.');
        }

        const destino = nuevo.nombre.toLowerCase();

        if (destino === 'aprobado') {
            throw new ErrorDeNegocio('La aprobación del diagnóstico tiene su propio proceso: use la acción de aprobar.');
        }

        if (destino === 'rechazado por el cliente') {
            throw new ErrorDeNegocio('El rechazo del cliente tiene su propio proceso: use la acción de registrar el rechazo.');
        }

        if (!esEditable(actual.estado) && (actual.estado ?? '').toLowerCase() !== 'finalizado') {
            throw new ErrorDeNegocio(MENSAJE_NO_MODIFICABLE);
        }

        if (actual.estado !== nuevo.nombre && !transicionesDe(actual.estado).includes(nuevo.nombre)) {
            throw new ErrorDeNegocio(`No se puede pasar un diagnóstico de '${actual.estado}' a '${nuevo.nombre}'.`);
        }

        const cambiado: Diagnostico = { ...actual, estadoDiagnosticoId: nuevo.id, estado: nuevo.nombre };

        diagnosticos = diagnosticos.map((item) => (item.id === id ? cambiado : item));
        registrar(id, 'Cambio de estado de diagnóstico', `Diagnóstico de ${cambiado.codigoRecepcion}: ${actual.estado} -> ${cambiado.estado}`);

        return demora(cambiado);
    },

    /**
     * Aprobación (#57). Replica la regla del criterio 3 —sólo desde `'Finalizado'`, con el literal
     * exacto— y registra el evento.
     *
     * **Lo que el mock no puede replicar** es la atomicidad: contra la API el cambio de estado y el
     * registro en `Bitacoras` van en la **misma transacción** con `registrarObligatorio`, porque el
     * «quién aprobó» sólo existe ahí. En memoria no hay transacción que emular.
     */
    async aprobar(id) {
        const actual = diagnosticos.find((item) => item.id === id);

        if (!actual) {
            throw diagnosticoInexistente();
        }

        if (!esAprobable(actual.estado)) {
            throw new ErrorDeNegocio(MENSAJE_SOLO_FINALIZADO);
        }

        const estadoAprobado = CATALOGOS_DE_DIAGNOSTICOS.estados.find((estado) => estado.nombre === 'Aprobado');
        const aprobado: Diagnostico = { ...actual, estadoDiagnosticoId: estadoAprobado?.id ?? actual.estadoDiagnosticoId, estado: 'Aprobado' };

        diagnosticos = diagnosticos.map((item) => (item.id === id ? aprobado : item));
        registrar(id, 'Aprobación de diagnóstico', `Diagnóstico de ${aprobado.codigoRecepcion} aprobado.`);

        return demora(aprobado);
    },

    /**
     * Rechazo (#58). Simétrico a `aprobar`: la misma forma, el motivo obligatorio y los dos estados
     * de §2.d.
     *
     * **Lo que el mock no puede replicar** es la atomicidad ni el usuario real: contra la API el
     * cambio de estado y el registro del motivo van en la misma transacción con
     * `registrarObligatorio`, porque el motivo sólo existe en la bitácora.
     */
    async registrarRechazo(id, motivo) {
        const actual = diagnosticos.find((item) => item.id === id);

        if (!actual) {
            throw diagnosticoInexistente();
        }

        if (!motivo || motivo.trim().length < 5) {
            throw new ErrorDeNegocio(`${MENSAJE_MOTIVO_DE_RECHAZO_REQUERIDO} Debe tener al menos 5 caracteres.`);
        }

        if (!esRechazable(actual.estado)) {
            throw new ErrorDeNegocio(`Solo se puede registrar el rechazo de un diagnóstico finalizado o aprobado. Este está en '${actual.estado}'.`);
        }

        const estadoRechazado = CATALOGOS_DE_DIAGNOSTICOS.estados.find((estado) => estado.nombre === 'Rechazado por el cliente');
        const rechazado: Diagnostico = { ...actual, estadoDiagnosticoId: estadoRechazado?.id ?? actual.estadoDiagnosticoId, estado: 'Rechazado por el cliente' };

        diagnosticos = diagnosticos.map((item) => (item.id === id ? rechazado : item));
        registrar(id, 'Rechazo del cliente', `Diagnóstico de ${rechazado.codigoRecepcion} rechazado por el cliente. Motivo: ${motivo.trim()}`);

        return demora(rechazado);
    },

    async listarHistorial(id) {
        if (!diagnosticos.some((item) => item.id === id)) {
            throw diagnosticoInexistente();
        }

        return demora(historial.filter((evento) => evento.diagnosticoId === id).map(({ diagnosticoId: _sin, ...evento }) => evento));
    }
};

/**
 * El historial del criterio 4, en memoria.
 *
 * Contra la API sale de `Bitacoras` con usuario e IP reales; acá no hay usuario ni IP de los que
 * hablar, así que se registra el evento con un nombre fijo. **Es la limitación del mock**, no una
 * simplificación del criterio: la API sí guarda quién.
 */
let historial: (EventoDeDiagnostico & { diagnosticoId: number })[] = [];

const registrar = (diagnosticoId: number, accion: string, descripcion: string) => {
    historial = [
        {
            diagnosticoId,
            id: historial.reduce((max, evento) => Math.max(max, evento.id), 0) + 1,
            fecha: new Date().toISOString(),
            accion,
            descripcion,
            usuarioId: 0,
            usuarioNombre: 'Modo local'
        },
        ...historial
    ];
};

/** El 50802 del procedimiento, para que el #56 al #58 lo compartan. */
export const diagnosticoInexistente = () => new ErrorDeNegocio(MENSAJE_DIAGNOSTICO_INEXISTENTE);

/** Acceso al almacén para los tiquetes siguientes del módulo (#56 a #59). */
export const almacenDeDiagnosticos = {
    leer: () => diagnosticos,
    escribir: (nuevos: Diagnostico[]) => {
        diagnosticos = nuevos;
    }
};
