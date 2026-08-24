import { ConfiguracionDeVentas, DevolucionDeVenta, EstadoDeVenta, PaginaDeVentas, Venta } from '@/types';
import { ErrorDeNegocio, VentasService } from '../contratos';
import { demora } from './almacen';
import { MENSAJE_MOTIVO_ANULACION_VENTA, MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO, MENSAJE_SIN_LINEAS } from '../../data/ventas';

/**
 * Mock de ventas (#101).
 *
 * **Más pobre que la API, nunca más permisivo.** No guarda ventas —tienen consecutivo y mueven
 * inventario, y un consecutivo inventado en `localStorage` chocaría con el real— pero **sí reproduce
 * la validación que rechaza**, para que el formulario se comporte igual.
 *
 * La configuración devuelve el límite en `0`, que **desactiva** el aviso de descuento en vez de
 * inventar un límite que la base no confirmó.
 */
export const ventasLocal: VentasService = {
    async listar() {
        return demora({ total: 0, pagina: 1, tamanioPagina: 25, ventas: [] } as PaginaDeVentas);
    },

    async obtener() {
        return demora(null);
    },

    async listarEstados() {
        return demora([] as EstadoDeVenta[]);
    },

    async obtenerConfiguracion() {
        return demora({ limiteDescuentos: 0, porcentajeImpuestoDefault: 0, moneda: 'CRC', clienteContadoId: null } as ConfiguracionDeVentas);
    },

    async crear(datos) {
        if (!datos.lineas?.length) {
            throw new ErrorDeNegocio(MENSAJE_SIN_LINEAS);
        }

        await demora(null);
        throw new ErrorDeNegocio('El registro de ventas no está disponible sin conexión.');
    },

    async agregarLinea() {
        await demora(null);
        throw new ErrorDeNegocio('El registro de ventas no está disponible sin conexión.');
    },

    /** #102. Rechaza: emitir una factura con consecutivo real no se puede simular. */
    async generarComprobante() {
        await demora(null);
        throw new ErrorDeNegocio('La generación de comprobantes no está disponible sin conexión.');
    },

    async obtenerComprobante() {
        return demora(null);
    },

    /** #103. Reproduce el rechazo por motivo vacío y después rechaza: nunca más permisivo. */
    async registrarDevolucion(_ventaId: number, datos: { motivo: string }) {
        if (!datos.motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO);
        }

        await demora(null);
        throw new ErrorDeNegocio('Las devoluciones no están disponibles sin conexión.');
    },

    async listarDevoluciones() {
        return demora([] as DevolucionDeVenta[]);
    },

    /** #104. Reproduce el rechazo por motivo vacío y después rechaza. */
    async anular(_ventaId: number, motivo: string) {
        if (!motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_ANULACION_VENTA);
        }

        await demora(null);
        throw new ErrorDeNegocio('La anulación de ventas no está disponible sin conexión.');
    },

    async obtenerMotivoAnulacion() {
        return demora(null);
    }
};
