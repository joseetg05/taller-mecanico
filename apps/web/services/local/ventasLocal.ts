import { ConfiguracionDeVentas, EstadoDeVenta, Venta } from '@/types';
import { ErrorDeNegocio, VentasService } from '../contratos';
import { demora } from './almacen';
import { MENSAJE_SIN_LINEAS } from '../../data/ventas';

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
        return demora([] as Venta[]);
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
    }
};
