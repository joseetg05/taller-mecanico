import { Compra, EstadoDeCompra, FormaDePago, PaginaDeComprasLista } from '@/types';
import { ComprasService, ErrorDeNegocio } from '../contratos';
import { demora } from './almacen';
import { MENSAJE_ABONO_SUPERA_TOTAL, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_MOTIVO_ANULACION_REQUERIDO } from '../../data/compras';

/**
 * Mock de compras (#97).
 *
 * **Más pobre que la API, nunca más permisivo.** No guarda nada —las compras son documentos con
 * consecutivo, y un consecutivo inventado en `localStorage` chocaría con el real en cuanto se conecte—
 * pero **sí reproduce las validaciones que rechazan**, para que el formulario se comporte igual.
 */
export const comprasLocal: ComprasService = {
    async listar() {
        return demora({ total: 0, pagina: 1, tamanioPagina: 25, compras: [] } as PaginaDeComprasLista);
    },

    async obtener() {
        return demora(null);
    },

    async listarEstados() {
        return demora([] as EstadoDeCompra[]);
    },

    async listarFormasDePago() {
        return demora([] as FormaDePago[]);
    },

    async crear(datos) {
        if (!datos.proveedorId || !datos.lineas?.length) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (datos.modalidad === 'parcial') {
            const total = datos.lineas.reduce((suma, linea) => suma + linea.cantidad * linea.costoUnitario, 0);

            /* La misma regla del procedimiento: sin ella el saldo quedaría negativo. */
            if ((datos.montoAbonado ?? 0) > total) {
                throw new ErrorDeNegocio(MENSAJE_ABONO_SUPERA_TOTAL);
            }
        }

        await demora(null);
        throw new ErrorDeNegocio('El registro de compras no está disponible sin conexión.');
    },

    async agregarLinea() {
        await demora(null);
        throw new ErrorDeNegocio('El registro de compras no está disponible sin conexión.');
    },

    /**
     * #98. **Rechaza siempre**: confirmar mueve inventario real, y un mock que dijera que sí dejaría al
     * usuario creyendo que las existencias subieron. Más pobre que la API, nunca más permisivo.
     */
    async confirmar() {
        await demora(null);
        throw new ErrorDeNegocio('La confirmación de compras no está disponible sin conexión.');
    },

    /** #99. Reproduce el rechazo por motivo vacío y después rechaza: nunca más permisivo que la API. */
    async anular(_id: number, motivo: string) {
        if (!motivo?.trim()) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_ANULACION_REQUERIDO);
        }

        await demora(null);
        throw new ErrorDeNegocio('La anulación de compras no está disponible sin conexión.');
    }
};
