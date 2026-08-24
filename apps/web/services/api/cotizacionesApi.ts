import { Cotizaciones, FiltrosDeCotizaciones, OrdenDeTrabajo, PrecargaDeCotizacion } from '@/types';
import { CotizacionesService } from '../contratos';
import { pedir } from './cliente';

const consulta = (filtros: FiltrosDeCotizaciones = {}): string => {
    const partes = Object.entries(filtros)
        .filter(([, valor]) => valor !== undefined && valor !== null && valor !== '')
        .map(([clave, valor]) => `${clave}=${encodeURIComponent(String(valor))}`);

    return partes.length > 0 ? `?${partes.join('&')}` : '';
};

export const cotizacionesApi: CotizacionesService = {
    listarEstadosDeCotizacion: () => pedir<{ id: number; nombre: string; activo: boolean }[]>('/cotizaciones/estados'),
    listar: (filtros) => pedir<Cotizaciones[]>(`/cotizaciones${consulta(filtros)}`),
    obtener: (id) => pedir<Cotizaciones | null>(`/cotizaciones/${id}`),

    /*
     * #60, criterio 1. `GET` con el **diagnóstico** en la ruta, no la cotización: todavía no existe.
     * Pide `cotizaciones/registrar` porque es el primer paso de generar una, no una consulta.
     */
    precargar: (diagnosticoId) => pedir<PrecargaDeCotizacion>(`/cotizaciones/precarga/${diagnosticoId}`),

    /*
     * #60, criterios 2 a 6. **No se manda ningún total**: los calcula el procedimiento y la API
     * rechaza el cuerpo con un 400 si vienen. La bandera de autorización del descuento tampoco
     * viaja: la pone la API leyendo los permisos de la sesión, o cualquiera se autorizaría solo.
     */
    crear: (datos) => pedir<Cotizaciones>('/cotizaciones', { method: 'POST', body: JSON.stringify(datos) }),

    /*
     * #61, criterios 1, 2 y 4. **Sin totales en el cuerpo**: los recalcula el procedimiento. Las
     * listas ausentes se conservan; `[]` las vacía.
     */
    actualizar: (id, cambios) => pedir<Cotizaciones>(`/cotizaciones/${id}`, { method: 'PATCH', body: JSON.stringify(cambios) }),

    /*
     * #61, criterio 3. `POST` y no `PATCH`: es una acción de negocio con su regla, su auditoría
     * obligatoria y su literal. **No manda ningún correo**: registra la fecha y cambia el estado.
     */
    registrarEnvio: (id) => pedir<Cotizaciones>(`/cotizaciones/${id}/envio`, { method: 'POST' }),

    /*
     * #62. Un solo endpoint para las tres operaciones, como el procedimiento: el tipo va en el
     * cuerpo. Las listas son **identificadores de línea**, que la lectura ya devuelve.
     */
    resolver: (id, resolucion) => pedir<Cotizaciones>(`/cotizaciones/${id}/resolucion`, { method: 'POST', body: JSON.stringify(resolucion) }),

    /*
     * #63. Devuelve **la orden**, no la cotización. Pide `ordenes/registrar`: lo que se crea es una
     * orden, así que el permiso es el de abrir trabajo en el taller, no el de presupuestarlo.
     */
    convertirEnOrden: (id, datos) => pedir<OrdenDeTrabajo>(`/cotizaciones/${id}/convertir`, { method: 'POST', body: JSON.stringify(datos) })
};
