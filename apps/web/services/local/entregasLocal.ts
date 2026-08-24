import { AutorizacionDeEntrega, EntregaDeVehiculo, EntregaNueva } from '@/types';
import { EntregasService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';
import { almacenDeOrdenes } from './ordenesLocal';
import {
    ESTADOS_DE_PAGO,
    ESTADOS_TERMINADOS_DE_ORDEN,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_TIENE_PENDIENTES,
    MENSAJE_ENTREGA_DUPLICADA,
    MENSAJE_FALTAN_CONFIRMACIONES,
    MENSAJE_KILOMETRAJE_MENOR,
    MENSAJE_ORDEN_INEXISTENTE,
    PLAZO_GARANTIA_POR_OMISION
} from '../../data/entregas';

/**
 * Entregas en memoria (#76). Arranca **vacío**: una entrega cuelga de una orden, y en el mock las
 * órdenes también arrancan vacías.
 *
 * **Más pobre que la API en dos cosas, y anotado**:
 *
 *   - no hay recepción en el mock, así que el kilometraje de ingreso sale de la orden si la trae y si no
 *     queda en `null`: **con `null` la validación del criterio 2 no puede correr**, y eso es más pobre,
 *     no más permisivo —la API sí lo valida—;
 *   - no cambia el estado de la orden a `'Entregada'` porque el catálogo de estados del mock es del #71.
 */
let entregas: EntregaDeVehiculo[] = [];

export const entregasLocal: EntregasService = {
    async obtenerContexto(ordenTrabajoId: number) {
        const orden = almacenDeOrdenes.leer().find((item) => item.id === ordenTrabajoId);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        return demora({
            ordenTrabajoId: orden.id,
            codigoOrden: orden.codigo,
            estado: orden.estado,
            placa: orden.placa,
            /* Sin recepción en el mock no hay kilometraje de ingreso que ofrecer. */
            kilometrajeIngreso: null,
            origenKilometraje: 'vehiculo',
            plazoGarantiaDias: PLAZO_GARANTIA_POR_OMISION,
            yaTieneEntrega: entregas.some((item) => item.ordenTrabajoId === ordenTrabajoId),
            estadosPago: ESTADOS_DE_PAGO
        });
    },

    async obtenerPorOrden(ordenTrabajoId: number) {
        return demora(entregas.find((item) => item.ordenTrabajoId === ordenTrabajoId) ?? null);
    },

    /**
     * Criterios 1 a 5. **Las mismas reglas que `sp_EntregasVehiculos_Insertar`**:
     *
     *   - las dos confirmaciones, con el literal del criterio 3;
     *   - el kilometraje de salida no puede ser menor al de ingreso **cuando hay ingreso conocido**;
     *   - **una entrega por orden**, que en la base no la impide ningún índice.
     */
    async registrar(ordenTrabajoId: number, datos: EntregaNueva) {
        const orden = almacenDeOrdenes.leer().find((item) => item.id === ordenTrabajoId);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        if (!datos.trabajosConfirmados || !datos.aceptacionCliente) {
            throw new ErrorDeNegocio(MENSAJE_FALTAN_CONFIRMACIONES);
        }

        if (entregas.some((item) => item.ordenTrabajoId === ordenTrabajoId)) {
            throw new ErrorDeNegocio(MENSAJE_ENTREGA_DUPLICADA);
        }

        const contexto = await this.obtenerContexto(ordenTrabajoId);

        if (contexto.kilometrajeIngreso !== null && datos.kilometrajeSalida < contexto.kilometrajeIngreso) {
            throw new ErrorDeNegocio(MENSAJE_KILOMETRAJE_MENOR);
        }

        /*
         * Criterio 1 del #77. **La autorización pasa por acá también** —`autorizarConPendientes` delega
         * en `registrar`— así que el bloqueo se saltea con la marca, no con una segunda copia de la
         * lógica. Sin `motivoAutorizacion` la petición es una entrega normal y los pendientes la
         * detienen.
         */
        const autorizada = Boolean((datos as AutorizacionDeEntrega).motivoAutorizacion?.trim());

        if (!autorizada && (await this.listarPendientes(ordenTrabajoId)).length > 0) {
            throw new ErrorDeNegocio(MENSAJE_TIENE_PENDIENTES);
        }

        const nueva: EntregaDeVehiculo = {
            id: entregas.reduce((maximo, item) => Math.max(maximo, item.id), 0) + 1,
            ordenTrabajoId,
            codigoOrden: orden.codigo,
            clienteNombre: orden.clienteNombre,
            placa: orden.placa,
            kilometrajeSalida: datos.kilometrajeSalida,
            fechaHoraEntrega: datos.fechaHoraEntrega ?? new Date().toISOString(),
            personaRecibe: datos.personaRecibe.trim(),
            observaciones: datos.observaciones?.trim() || null,
            recomendaciones: datos.recomendaciones?.trim() || null,
            proximaFechaServicio: datos.proximaFechaServicio ?? null,
            estadoPagoId: datos.estadoPagoId,
            estadoPago: ESTADOS_DE_PAGO.find((estado) => estado.estadoPagoId === datos.estadoPagoId)?.nombre ?? null,
            aceptacionCliente: true
        };

        entregas = [...entregas, nueva];

        return demora(nueva);
    },

    /**
     * Los pendientes (#77). **Más pobre que la API y anotado**: el mock sólo puede comprobar el estado
     * de la orden —no tiene facturas ni actividades— así que la lista es más corta. No es más permisiva:
     * el bloqueo por estado es el mismo, y lo que el mock no ve, tampoco lo autoriza.
     */
    async listarPendientes(ordenTrabajoId: number) {
        const orden = almacenDeOrdenes.leer().find((item) => item.id === ordenTrabajoId);

        if (!orden) {
            throw new ErrorDeNegocio(MENSAJE_ORDEN_INEXISTENTE);
        }

        const terminada = ESTADOS_TERMINADOS_DE_ORDEN.some((nombre) => nombre.toLowerCase() === (orden.estado ?? '').toLowerCase());

        return demora(terminada ? [] : [{ clave: 'estado', detalle: `La orden está en estado ${orden.estado}: todavía no está terminada.` }]);
    },

    /**
     * Autorización con pendientes (#77). El motivo es obligatorio, igual que en la API.
     *
     * **Más pobre y anotado**: el mock no tiene bitácora, así que **la excepción no queda registrada en
     * ningún lado**. Contra la API el motivo entra en `Bitacoras` dentro de la transacción.
     */
    async autorizarConPendientes(ordenTrabajoId: number, datos: AutorizacionDeEntrega) {
        if (!datos.motivoAutorizacion?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_REQUERIDO);
        }

        return this.registrar(ordenTrabajoId, datos);
    }
};
