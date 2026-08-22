import { CatalogosDeGarantias, Garantia } from '@/types';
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
    }
};
