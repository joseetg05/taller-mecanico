import { CambiosDeCotizacion, Cotizacion, CotizacionNueva, PrecargaDeCotizacion } from '@/types';
import { CotizacionesService, ErrorDeNegocio } from '../contratos';
import { demora, permisosDeLaSesion } from './almacen';
import { almacenDeDiagnosticos } from './diagnosticosLocal';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../data/diagnosticos-semilla';
import {
    CLAVE_APLICAR_DESCUENTO,
    ESTADOS_DE_COTIZACION,
    ESTADO_INICIAL,
    LIMITE_DESCUENTOS,
    MENSAJE_COTIZACION_INEXISTENTE,
    MENSAJE_DESCUENTO_MAYOR_QUE_TOTAL,
    MENSAJE_NO_COTIZABLE,
    MENSAJE_NO_MODIFICABLE,
    ESTADOS_DE_COTIZACION as ESTADOS,
    esEditable,
    MENSAJE_SOLO_APROBADO,
    PORCENTAJE_IMPUESTO_MOCK,
    calcularTotales,
    estaVencida,
    mensajeDescuentoNoAutorizado,
    porcentajeDeDescuento,
    siguienteCodigo,
    vencimientoPorOmision
} from '../../data/cotizaciones';

/**
 * Cotizaciones en memoria. Arranca **vacío**: una cotización cuelga de un diagnóstico aprobado, y en
 * el mock los diagnósticos también arrancan vacíos.
 */
let cotizaciones: Cotizacion[] = [];

/**
 * La misma validación que `sp_Diagnosticos_ValidarCotizable`, con **los mismos literales y en el
 * mismo orden**: primero el rechazo (criterio 3 del #58) y después la aprobación (criterio 5 del
 * #60). El mock no es más permisivo.
 */
function diagnosticoCotizable(diagnosticoId: number) {
    const diagnostico = almacenDeDiagnosticos.leer().find((item) => item.id === diagnosticoId);

    if (!diagnostico) {
        throw new ErrorDeNegocio('El diagnóstico no existe.');
    }

    const estado = (diagnostico.estado ?? '').toLowerCase();

    if (estado === 'rechazado por el cliente') {
        throw new ErrorDeNegocio(MENSAJE_NO_COTIZABLE);
    }

    if (estado !== 'aprobado') {
        throw new ErrorDeNegocio(`${MENSAJE_SOLO_APROBADO} Este está en '${diagnostico.estado}'.`);
    }

    return diagnostico;
}

export const cotizacionesLocal: CotizacionesService = {
    async listar(filtros = {}) {
        let resultado = [...cotizaciones];

        if (filtros.diagnosticoId) {
            resultado = resultado.filter((item) => item.diagnosticoId === filtros.diagnosticoId);
        }

        if (filtros.clienteId) {
            resultado = resultado.filter((item) => item.clienteId === filtros.clienteId);
        }

        if (filtros.vehiculoId) {
            resultado = resultado.filter((item) => item.vehiculoId === filtros.vehiculoId);
        }

        if (filtros.estadoCotizacionId) {
            resultado = resultado.filter((item) => item.estadoCotizacionId === filtros.estadoCotizacionId);
        }

        if (filtros.desde) {
            resultado = resultado.filter((item) => (item.fechaEmision ?? '') >= filtros.desde!);
        }

        if (filtros.hasta) {
            resultado = resultado.filter((item) => (item.fechaEmision ?? '') < filtros.hasta!);
        }

        /* La bandera se recalcula en cada lectura: depende del reloj, igual que en el procedimiento. */
        resultado = resultado.map((item) => ({ ...item, estaVencida: estaVencida(item.fechaVencimiento, item.estado) }));
        resultado.sort((a, b) => (b.fechaEmision ?? '').localeCompare(a.fechaEmision ?? ''));

        return demora(resultado);
    },

    async obtener(id) {
        const encontrada = cotizaciones.find((item) => item.id === id);

        return demora(encontrada ? { ...encontrada, estaVencida: estaVencida(encontrada.fechaVencimiento, encontrada.estado) } : null);
    },

    /**
     * Criterio 1. Reparte las horas del diagnóstico entre sus servicios igual que el procedimiento y
     * trae los precios **del catálogo**, todavía sin congelar.
     */
    async precargar(diagnosticoId) {
        const diagnostico = diagnosticoCotizable(diagnosticoId);
        const horas = diagnostico.manoObraEstimadaHoras ?? 0;
        const cantidadDeServicios = diagnostico.servicios.length;

        const precarga: PrecargaDeCotizacion = {
            diagnosticoId: diagnostico.id,
            clienteId: diagnostico.clienteId,
            clienteNombre: diagnostico.clienteNombre,
            vehiculoId: diagnostico.vehiculoId,
            placa: diagnostico.placa,
            marca: diagnostico.marca,
            modelo: diagnostico.modelo,
            codigoRecepcion: diagnostico.codigoRecepcion,
            problemasEncontrados: diagnostico.problemasEncontrados,
            recomendaciones: diagnostico.recomendaciones,
            manoObraEstimadaHoras: diagnostico.manoObraEstimadaHoras,
            costoEstimado: diagnostico.costoEstimado,
            limiteDescuentos: LIMITE_DESCUENTOS,
            servicios: diagnostico.servicios.map((servicio) => ({
                servicioId: servicio.id,
                nombre: servicio.nombre,
                codigoInterno: servicio.codigoInterno,
                horasSugeridas: cantidadDeServicios > 0 ? Math.round((horas / cantidadDeServicios) * 100) / 100 : null,
                precioCatalogo: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === servicio.id)?.precioBase ?? servicio.precioVigente,
                porcentajeImpuesto: PORCENTAJE_IMPUESTO_MOCK
            })),
            repuestos: diagnostico.repuestos.map((repuesto) => ({
                productoId: repuesto.id,
                nombre: repuesto.nombre,
                codigoInterno: repuesto.codigoInterno,
                cantidad: repuesto.cantidad,
                precioCatalogo: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === repuesto.id)?.precioVenta ?? repuesto.precioVigente,
                porcentajeImpuesto: PORCENTAJE_IMPUESTO_MOCK,
                existenciaDisponible: repuesto.existenciaDisponible
            }))
        };

        return demora(precarga);
    },

    /**
     * Criterios 2 a 5. **Las mismas reglas que el procedimiento**: valida el diagnóstico, genera el
     * consecutivo, calcula los totales con el impuesto por línea y controla el descuento contra el
     * límite.
     *
     * **La autorización del descuento se mira sobre los permisos de la sesión del mock**, igual que
     * la API la mira sobre los de la petición. Sin eso, el mock dejaría pasar cualquier descuento y
     * la pantalla parecería andar hasta que se conectara la API.
     */
    async crear(datos: CotizacionNueva) {
        const diagnostico = diagnosticoCotizable(datos.diagnosticoId);

        const servicios = (datos.servicios ?? []).filter((linea) => linea.servicioId > 0);
        const repuestos = (datos.repuestos ?? []).filter((linea) => linea.productoId > 0 && linea.cantidad > 0 && linea.precioUnitario >= 0);

        const lineas = [
            ...servicios.map((linea) => ({ monto: Number(linea.costoManoObra) || 0, porcentajeImpuesto: PORCENTAJE_IMPUESTO_MOCK })),
            ...repuestos.map((linea) => ({ monto: (Number(linea.cantidad) || 0) * (Number(linea.precioUnitario) || 0), porcentajeImpuesto: PORCENTAJE_IMPUESTO_MOCK }))
        ];

        const descuentos = datos.descuentos ?? 0;
        const totales = calcularTotales(lineas, descuentos);
        const base = totales.subtotal + totales.impuestos;

        if (descuentos > base) {
            throw new ErrorDeNegocio(MENSAJE_DESCUENTO_MAYOR_QUE_TOTAL);
        }

        /* Criterio 3, con el mismo orden que el procedimiento: primero el imposible, después el límite. */
        if (descuentos > 0 && base > 0) {
            const porcentaje = porcentajeDeDescuento(descuentos, base);

            if (porcentaje > LIMITE_DESCUENTOS && !permisosDeLaSesion().includes(CLAVE_APLICAR_DESCUENTO)) {
                throw new ErrorDeNegocio(mensajeDescuentoNoAutorizado(porcentaje, LIMITE_DESCUENTOS));
            }
        }

        const estadoInicial = ESTADOS_DE_COTIZACION.find((estado) => estado.nombre === ESTADO_INICIAL);
        const ahora = new Date();

        const nueva: Cotizacion = {
            id: cotizaciones.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
            codigo: siguienteCodigo(cotizaciones.map((item) => item.codigo), ahora.getFullYear()),
            diagnosticoId: diagnostico.id,
            codigoRecepcion: diagnostico.codigoRecepcion,
            clienteId: diagnostico.clienteId,
            clienteNombre: diagnostico.clienteNombre,
            vehiculoId: diagnostico.vehiculoId,
            placa: diagnostico.placa,
            marca: diagnostico.marca,
            modelo: diagnostico.modelo,
            fechaEmision: ahora.toISOString(),
            fechaVencimiento: datos.fechaVencimiento ?? vencimientoPorOmision(ahora),
            ...totales,
            condiciones: datos.condiciones?.trim() || null,
            // Criterio 4 del #55 y de acá: el estado lo fija el sistema, no el formulario.
            estadoCotizacionId: estadoInicial?.id ?? 1,
            estado: estadoInicial?.nombre ?? ESTADO_INICIAL,
            usuarioResuelveId: null,
            usuarioResuelveNombre: null,
            fechaResolucion: null,
            estaVencida: false,
            /* Los precios se **copian**: desde acá el catálogo puede cambiar sin mover esta cotización. */
            servicios: servicios.map((linea, indice) => ({
                id: indice + 1,
                servicioId: linea.servicioId,
                nombre: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId)?.nombre ?? null,
                codigoInterno: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId)?.codigoInterno ?? null,
                horasManoObra: linea.horasManoObra,
                costoManoObra: linea.costoManoObra,
                aprobado: false
            })),
            repuestos: repuestos.map((linea, indice) => ({
                id: indice + 1,
                productoId: linea.productoId,
                nombre: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.nombre ?? null,
                codigoInterno: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.codigoInterno ?? null,
                cantidad: linea.cantidad,
                precioUnitario: linea.precioUnitario,
                aprobado: false
            }))
        };

        cotizaciones = [...cotizaciones, nueva];

        return demora(nueva);
    },

    /**
     * Criterios 1, 2 y 4 del #61. **Las mismas reglas que el procedimiento**: valida el estado con el
     * literal exacto, reemplaza las listas que vengan, conserva las que no, y **recalcula** los
     * totales.
     *
     * Y como en la API, **los precios no se refrescan contra el catálogo**: se guarda lo que viene.
     */
    async actualizar(id: number, cambios: CambiosDeCotizacion) {
        const actual = cotizaciones.find((item) => item.id === id);

        if (!actual) {
            throw cotizacionInexistente();
        }

        if (!esEditable(actual.estado, actual.usuarioResuelveId)) {
            /* Vencida no es «resuelta»: le toca otro texto, igual que en el procedimiento. */
            const resuelta = actual.usuarioResuelveId !== null || ['aprobada', 'rechazada'].includes((actual.estado ?? '').toLowerCase());

            throw new ErrorDeNegocio(resuelta ? MENSAJE_NO_MODIFICABLE : `Solo se puede modificar una cotización pendiente o enviada. Esta está en '${actual.estado}'.`);
        }

        const servicios = cambios.servicios === undefined ? actual.servicios.map((linea) => ({ servicioId: linea.servicioId, horasManoObra: linea.horasManoObra ?? 0, costoManoObra: linea.costoManoObra ?? 0 })) : cambios.servicios;
        const repuestos = cambios.repuestos === undefined ? actual.repuestos.map((linea) => ({ productoId: linea.productoId, cantidad: linea.cantidad ?? 0, precioUnitario: linea.precioUnitario ?? 0 })) : cambios.repuestos;

        const lineas = [
            ...servicios.map((linea) => ({ monto: Number(linea.costoManoObra) || 0, porcentajeImpuesto: PORCENTAJE_IMPUESTO_MOCK })),
            ...repuestos.map((linea) => ({ monto: (Number(linea.cantidad) || 0) * (Number(linea.precioUnitario) || 0), porcentajeImpuesto: PORCENTAJE_IMPUESTO_MOCK }))
        ];

        const descuentos = cambios.descuentos ?? actual.descuentos ?? 0;
        const totales = calcularTotales(lineas, descuentos);
        const base = totales.subtotal + totales.impuestos;

        if (descuentos > base) {
            throw new ErrorDeNegocio(MENSAJE_DESCUENTO_MAYOR_QUE_TOTAL);
        }

        if (descuentos > 0 && base > 0) {
            const porcentaje = porcentajeDeDescuento(descuentos, base);

            if (porcentaje > LIMITE_DESCUENTOS && !permisosDeLaSesion().includes(CLAVE_APLICAR_DESCUENTO)) {
                throw new ErrorDeNegocio(mensajeDescuentoNoAutorizado(porcentaje, LIMITE_DESCUENTOS));
            }
        }

        const actualizada: Cotizacion = {
            ...actual,
            fechaVencimiento: cambios.fechaVencimiento ?? actual.fechaVencimiento,
            condiciones: cambios.condiciones === undefined ? actual.condiciones : cambios.condiciones.trim() || null,
            ...totales,
            servicios: servicios.map((linea, indice) => ({
                id: indice + 1,
                servicioId: linea.servicioId,
                nombre: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId)?.nombre ?? null,
                codigoInterno: CATALOGOS_DE_DIAGNOSTICOS.servicios.find((item) => item.id === linea.servicioId)?.codigoInterno ?? null,
                horasManoObra: linea.horasManoObra,
                costoManoObra: linea.costoManoObra,
                /* Se pierde el `Aprobado` del #62 — y está bien: una resuelta no se edita (§2.d). */
                aprobado: false
            })),
            repuestos: repuestos.map((linea, indice) => ({
                id: indice + 1,
                productoId: linea.productoId,
                nombre: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.nombre ?? null,
                codigoInterno: CATALOGOS_DE_DIAGNOSTICOS.repuestos.find((item) => item.id === linea.productoId)?.codigoInterno ?? null,
                cantidad: linea.cantidad,
                precioUnitario: linea.precioUnitario,
                aprobado: false
            }))
        };

        cotizaciones = cotizaciones.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
    },

    /**
     * Criterio 3 del #61. Cambia el estado a `'Enviada'`. **No manda ningún correo**, igual que la
     * API: la fecha de envío contra la API vive en la bitácora, y en el mock no hay bitácora — así
     * que la única señal es el estado. Queda dicho.
     */
    async registrarEnvio(id: number) {
        const actual = cotizaciones.find((item) => item.id === id);

        if (!actual) {
            throw cotizacionInexistente();
        }

        if (!esEditable(actual.estado, actual.usuarioResuelveId)) {
            throw new ErrorDeNegocio(MENSAJE_NO_MODIFICABLE);
        }

        if (actual.fechaVencimiento && new Date(actual.fechaVencimiento) < new Date()) {
            throw new ErrorDeNegocio('La cotización ya venció. Actualice la fecha de vencimiento antes de enviarla.');
        }

        const enviada = ESTADOS.find((estado) => estado.nombre === 'Enviada');
        const actualizada: Cotizacion = { ...actual, estadoCotizacionId: enviada?.id ?? 2, estado: enviada?.nombre ?? 'Enviada' };

        cotizaciones = cotizaciones.map((item) => (item.id === id ? actualizada : item));

        return demora(actualizada);
    }
};

/** El 50902 del procedimiento, para que los tiquetes siguientes del módulo lo compartan. */
export const cotizacionInexistente = () => new ErrorDeNegocio(MENSAJE_COTIZACION_INEXISTENTE);

/** Acceso al almacén para los tiquetes siguientes del módulo (#61 a #64). */
export const almacenDeCotizaciones = {
    leer: () => cotizaciones,
    escribir: (nuevas: Cotizacion[]) => {
        cotizaciones = nuevas;
    }
};
