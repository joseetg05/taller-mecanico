import { Diagnostico, DiagnosticoNuevo } from '@/types';
import { DiagnosticosService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import { ESTADO_INICIAL, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_DIAGNOSTICO_INEXISTENTE } from '../../data/diagnosticos';
import { almacenDeRecepciones } from './recepcionesLocal';

/**
 * Diagnósticos en memoria del módulo. Arranca **vacío**: un diagnóstico cuelga de una recepción, y
 * en el mock las recepciones también arrancan vacías.
 */
let diagnosticos: Diagnostico[] = [];

export const diagnosticosLocal: DiagnosticosService = {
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

        resultado.sort((a, b) => (b.fechaHora ?? '').localeCompare(a.fechaHora ?? ''));

        return demora(resultado);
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
            .map((mecanico) => ({ id: mecanico.id, nombre: mecanico.nombre, especialidad: mecanico.especialidad }));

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
    }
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
