import { CajeroConPagos, CuadreDeFactura, Factura, FormaDePago, PaginaDePagos } from '@/types';
import { PagosService } from '../contratos';
import { demora } from './almacen';

/**
 * El mock puede ser **más pobre, nunca más permisivo** (§11.6): valida la suma y el saldo igual que el
 * procedimiento, y falla con los mismos literales.
 */
export const pagosLocal: PagosService = {
    async listarFormasDePago() {
        return demora<FormaDePago[]>([
            { formaPagoId: 1, nombre: 'Efectivo' },
            { formaPagoId: 2, nombre: 'Tarjeta' },
            { formaPagoId: 3, nombre: 'Transferencia' },
            { formaPagoId: 4, nombre: 'Sinpe Móvil' },
            { formaPagoId: 5, nombre: 'Crédito' }
        ]);
    },

    async registrar(_facturaId, datos) {
        const suma = datos.formas.reduce((total, forma) => total + forma.monto, 0);

        if (suma !== datos.monto) {
            throw new Error('La suma de las formas de pago no coincide con el monto.');
        }

        return demora<Factura>(null as unknown as Factura);
    },

    async obtenerCuadre(facturaId) {
        return demora<CuadreDeFactura>({
            facturaId,
            codigo: '',
            facturado: 0,
            pagado: 0,
            saldoAlmacenado: 0,
            saldoCalculado: 0,
            cantidadPagos: 0,
            estado: null,
            hayDiscrepancia: false,
            aviso: null
        });
    },

    /* Más pobre, nunca más permisivo: pagina y resume igual que la API, aunque sin datos. */
    async listar(filtros = {}) {
        return demora<PaginaDePagos>({
            total: 0,
            pagina: filtros.pagina ?? 1,
            tamanioPagina: filtros.tamanioPagina ?? 25,
            pagos: [],
            resumen: []
        });
    },

    async listarCajeros() {
        return demora<CajeroConPagos[]>([]);
    }
};
