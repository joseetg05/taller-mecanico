import { DatosDelTaller, EstadoDeFactura, Factura, PaginaDeFacturas } from '@/types';
import { ErrorDeNegocio, FacturasService } from '../contratos';
import { demora } from './almacen';
import { MENSAJE_MOTIVO_ANULACION_FACTURA, MENSAJE_SIN_DETALLE } from '../../data/facturas';

/**
 * Mock de facturación (#106).
 *
 * **Más pobre que la API, nunca más permisivo.** No emite facturas —tienen consecutivo real— pero
 * reproduce la validación que rechaza. El límite de descuento vuelve en `0`, que **desactiva** el
 * aviso en vez de inventar un límite que la base no confirmó.
 */
export const facturasLocal: FacturasService = {
    async listar() {
        return demora({ total: 0, pagina: 1, tamanioPagina: 25, facturas: [] } as PaginaDeFacturas);
    },

    async obtener() {
        return demora(null);
    },

    async listarEstados() {
        return demora([] as EstadoDeFactura[]);
    },

    async obtenerDatosDelTaller() {
        return demora({
            nombreTaller: null,
            identificacionJuridica: null,
            direccion: null,
            telefono: null,
            correo: null,
            moneda: 'CRC',
            limiteDescuentos: 0,
            porcentajeImpuestoDefault: 0
        } as DatosDelTaller);
    },

    async crear(datos) {
        if (!datos.productos?.length && !datos.servicios?.length) {
            throw new ErrorDeNegocio(MENSAJE_SIN_DETALLE);
        }

        await demora(null);
        throw new ErrorDeNegocio('La emisión de facturas no está disponible sin conexión.');
    },

    async agregarProducto() {
        await demora(null);
        throw new ErrorDeNegocio('La emisión de facturas no está disponible sin conexión.');
    },

    async agregarServicio() {
        await demora(null);
        throw new ErrorDeNegocio('La emisión de facturas no está disponible sin conexión.');
    },

    async actualizarEstadoYSaldo() {
        await demora(null);
        throw new ErrorDeNegocio('El cálculo de saldos no está disponible sin conexión.');
    },

    /** #108. Reproduce el rechazo por motivo vacío y después rechaza. */
    async anular(_id: number, motivo: string) {
        if (!motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_ANULACION_FACTURA);
        }

        await demora(null);
        throw new ErrorDeNegocio('La anulación de facturas no está disponible sin conexión.');
    },

    async obtenerMotivoAnulacion() {
        return demora(null);
    },

    async obtenerParaImpresion() {
        await demora(null);
        throw new ErrorDeNegocio('La impresión de facturas no está disponible sin conexión.');
    }
};
