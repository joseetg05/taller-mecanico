/**
 * Literales del módulo de diagnósticos (#55 a #59).
 *
 * Los que también redacta la API están copiados palabra por palabra.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from './errores';

/** Criterio 5 del #55: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Diagnóstico registrado correctamente.';

/** Criterio 5 del #55: el fallo, con los datos conservados en el diálogo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo registrar el diagnóstico, intente nuevamente.';

export const MENSAJE_DIAGNOSTICO_INEXISTENTE = 'El diagnóstico no existe.';

/** Los tres estados de la grilla, con el criterio del #42. */
export const MENSAJE_SIN_DIAGNOSTICOS = 'No hay diagnósticos registrados.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron diagnósticos con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los diagnósticos, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de diagnósticos.';

export const SIN_SERVICIOS = 'No se agregaron servicios requeridos.';
export const SIN_REPUESTOS = 'No se agregaron repuestos necesarios.';

/** El estado en el que nace todo diagnóstico (criterio 5). Se muestra, no se elige. */
export const ESTADO_INICIAL = 'Pendiente';

/**
 * **Lo que hay que decir en la pantalla**, y es la parte más importante de este archivo.
 *
 * Los criterios 2 y 3 piden servicios y repuestos «con su cantidad y precio», y el esquema **no
 * tiene esas columnas**: `ServiciosXDiagnosticos` es `(DiagnosticoID, ServicioID)` y
 * `RepuestosXDiagnosticos` agrega sólo `Cantidad`.
 *
 * No es un olvido: los precios están en `ServiciosXCotizaciones` y `ProductosXCotizaciones`. **El
 * esquema pone el precio en la cotización**, que es la que lo congela.
 *
 * Consecuencia que el usuario tiene que ver: **el precio que muestra el diagnóstico es el vigente
 * hoy**. Si el catálogo cambia mañana, el estimado de este diagnóstico cambia con él. Sin este
 * aviso, alguien puede leer el total como un compromiso de precio.
 */
export const AVISO_PRECIOS_VIGENTES = 'Los precios son los vigentes del catálogo y sirven para estimar. El precio en firme se congela en la cotización.';

/** Y el mismo aviso, corto, para el pie del subtotal. */
export const AVISO_PRECIOS_CORTO = 'Estimado con precios vigentes.';

/** Cuando la existencia no alcanza para la cantidad pedida (criterio 3). */
export const AVISO_EXISTENCIA_INSUFICIENTE = 'La existencia disponible no alcanza para la cantidad indicada.';

/** El color del tag de estado. Los cinco que siembra `sp_Diagnosticos_SembrarEstados`. */
export const severidadDeEstado = (estado: string | null): 'success' | 'info' | 'warning' | 'danger' | null => {
    switch ((estado ?? '').toLowerCase()) {
        case 'aprobado':
            return 'success';
        case 'finalizado':
            return 'info';
        case 'pendiente':
        case 'en revisión':
            return 'warning';
        case 'rechazado por el cliente':
            return 'danger';
        default:
            return null;
    }
};

/**
 * El costo estimado que la pantalla **propone**: la suma de los precios vigentes.
 *
 * Los servicios no tienen cantidad —la tabla no la tiene— así que cuentan una vez. Los repuestos
 * multiplican por su cantidad.
 *
 * Es una **propuesta**: el usuario puede corregir `costoEstimado`, porque el criterio 1 lo pide como
 * campo del formulario y hay costos que no salen de estas dos listas (grúa, insumos, terceros).
 */
export const costoEstimadoSugerido = (servicios: { precioVigente: number }[], repuestos: { precioVigente: number; cantidad: number }[]): number =>
    servicios.reduce((total, servicio) => total + servicio.precioVigente, 0) + repuestos.reduce((total, repuesto) => total + repuesto.precioVigente * repuesto.cantidad, 0);
