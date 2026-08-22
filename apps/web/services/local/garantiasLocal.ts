import { CatalogosDeGarantias, ContextoDeOrdenDeGarantia, Garantia, PaginaDeGarantias, ReclamoDeGarantia, ResolucionDeReclamo } from '@/types';
import { GarantiasService } from '../contratos';
import { demora } from './almacen';

/**
 * El mock puede ser **más pobre, nunca más permisivo** (§11.6): rechaza el vencimiento anterior al
 * inicio y la garantía sin documento, igual que el procedimiento.
 */
export const garantiasLocal: GarantiasService = {
    async listarCatalogos() {
        return demora<CatalogosDeGarantias>({
            coberturas: [
                { id: 1, nombre: 'Servicios realizados' },
                { id: 2, nombre: 'Mano de obra' },
                { id: 3, nombre: 'Repuestos instalados' },
                { id: 4, nombre: 'Productos vendidos' }
            ],
            estados: [
                { id: 1, nombre: 'Vigente' },
                { id: 2, nombre: 'Vencida' },
                { id: 3, nombre: 'Anulada' }
            ],
            plazoGarantiasDefault: 90
        });
    },

    /* Más pobre, nunca más permisivo: pagina igual que la API, aunque sin datos. */
    async listar(filtros = {}) {
        return demora<PaginaDeGarantias>({
            total: 0,
            pagina: filtros.pagina ?? 1,
            tamanioPagina: filtros.tamanioPagina ?? 25,
            diasUmbral: 30,
            garantias: []
        });
    },

    async notificarProximasAVencer() {
        return demora({ generadas: 0 });
    },

    async obtener() {
        return demora<Garantia>(null as unknown as Garantia);
    },

    async crear(datos) {
        if (!datos.ordenTrabajoId && !datos.ventaId) {
            throw new Error('Debe indicar la orden de trabajo o la venta que cubre la garantía.');
        }

        if (datos.fechaVencimiento && datos.fechaVencimiento < datos.fechaInicio) {
            throw new Error('La fecha de vencimiento no puede ser anterior a la de inicio.');
        }

        return demora<Garantia>(null as unknown as Garantia);
    },

    async listarEstadosDeReclamo() {
        return demora([
            { id: 1, nombre: 'Pendiente' },
            { id: 2, nombre: 'Procede' },
            { id: 3, nombre: 'No procede' }
        ]);
    },

    async listarReclamos() {
        return demora<ReclamoDeGarantia[]>([]);
    },

    async crearReclamo(datos) {
        if (!datos.descripcionProblema.trim()) {
            throw new Error('Debe describir el problema reportado.');
        }

        return demora<ReclamoDeGarantia>(null as unknown as ReclamoDeGarantia);
    },

    async obtenerContextoDeOrden(reclamoId) {
        return demora<ContextoDeOrdenDeGarantia>({
            reclamoGarantiaId: reclamoId,
            garantiaId: 0,
            ordenOrigenId: null,
            ordenOrigen: null,
            vehiculoId: null,
            vehiculo: null,
            cotizacionId: null,
            clienteId: null,
            /* Más pobre, nunca más permisivo: el mock no ofrece generar la orden. */
            puedeGenerarOrden: false
        });
    },

    async resolverReclamo(_reclamoId, datos) {
        if (!datos.resolucion.trim()) {
            throw new Error('Debe describir la resolución del reclamo.');
        }

        return demora<ResolucionDeReclamo>(null as unknown as ResolucionDeReclamo);
    }
};
