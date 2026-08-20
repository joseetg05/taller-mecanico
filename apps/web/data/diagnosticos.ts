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

/* --- #56: modificar y cambiar estado --- */

/** Criterio 2 del #56, **literal exacto**. */
export const MENSAJE_NO_MODIFICABLE = 'No se puede modificar un diagnóstico aprobado o rechazado.';

/** Criterio 4 del #56: el literal del cambio correcto. */
export const MENSAJE_ESTADO_ACTUALIZADO = 'Estado del diagnóstico actualizado.';

/** Criterio 5 del #56: el fallo de la edición, conservando los datos en pantalla. */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el diagnóstico, intente nuevamente.';

export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado del diagnóstico, intente nuevamente.';

export const SIN_HISTORIAL = 'Todavía no hay cambios registrados.';

/**
 * Los estados en los que **se puede editar** (criterio 1).
 *
 * La regla la impone el servidor —`sp_Diagnosticos_ValidarEditable` rechaza con 409— y esto sólo
 * decide si se ofrece el botón: ofrecer una acción que va a fallar es peor que no ofrecerla, pero
 * esconderla no es la seguridad.
 */
export const ESTADOS_EDITABLES = ['pendiente', 'en revisión'];

export const esEditable = (estado: string | null): boolean => ESTADOS_EDITABLES.includes((estado ?? '').toLowerCase());

/**
 * Las transiciones que **este tiquete** ofrece, espejo del `CASE` de
 * `sp_Diagnosticos_CambiarEstado`.
 *
 * `'Aprobado'` y `'Rechazado por el cliente'` **no están**, y no es un olvido: la aprobación es el
 * #57 y el rechazo el #58, cada uno con su propio proceso y su propio permiso. El procedimiento
 * rechaza el intento por acá con un mensaje que dice por dónde va cada uno.
 *
 * `'Finalizado'` puede volver a `'En revisión'` pero **no a `'Pendiente'`**: retroceder dos pasos
 * borraría el rastro de que el diagnóstico estuvo completo.
 */
export const TRANSICIONES_DE_DIAGNOSTICO: Record<string, string[]> = {
    pendiente: ['En revisión', 'Finalizado'],
    'en revisión': ['Pendiente', 'Finalizado'],
    finalizado: ['En revisión'],
    aprobado: [],
    'rechazado por el cliente': []
};

export const transicionesDe = (estado: string | null): string[] => TRANSICIONES_DE_DIAGNOSTICO[(estado ?? '').toLowerCase()] ?? [];

/* --- #57: aprobar --- */

/** Criterio 2 del #57, **literal exacto**. */
export const CONFIRMAR_APROBACION = '¿Desea aprobar este diagnóstico?';

/** Criterio 3 del #57, **literal exacto**. Lo redacta también `sp_Diagnosticos_Aprobar`. */
export const MENSAJE_SOLO_FINALIZADO = 'Solo se puede aprobar un diagnóstico finalizado.';

/** Criterio 4 del #57: el literal de la aprobación correcta. */
export const MENSAJE_APROBADO = 'Diagnóstico aprobado correctamente.';

/** Criterio 5 del #57: el fallo, **manteniendo el estado original**. */
export const MENSAJE_APROBACION_FALLIDA = 'No se pudo aprobar el diagnóstico, intente nuevamente.';

/**
 * El estado desde el que se puede aprobar (criterio 3).
 *
 * La regla la impone el servidor —409 con el literal— y esto sólo decide si se ofrece el botón.
 */
export const esAprobable = (estado: string | null): boolean => (estado ?? '').toLowerCase() === 'finalizado';

/**
 * La segunda línea del diálogo de aprobación. No es del criterio: explica **qué habilita** aprobar,
 * que es lo que hace que la decisión no sea a ciegas.
 *
 * Aprobar es la precondición de cotizar (#60), y el diagnóstico deja de ser editable (#56, criterio
 * 2). Las dos cosas importan antes de confirmar.
 */
export const DETALLE_APROBACION = 'Una vez aprobado, el diagnóstico ya no se puede modificar y queda listo para cotizar.';

/* --- #58: rechazo del cliente --- */

/** Criterio 4 del #58: el literal del registro correcto. */
export const MENSAJE_RECHAZO_REGISTRADO = 'Rechazo registrado correctamente.';

/** Criterio 5 del #58: el fallo, **manteniendo el estado original**. */
export const MENSAJE_RECHAZO_FALLIDO = 'No se pudo registrar el rechazo, intente nuevamente.';

/**
 * Criterio 3 del #58, **literal exacto**.
 *
 * **No se muestra en esta pantalla**: la regla se aplica cuando alguien intenta **cotizar** (#60), y
 * el literal vive acá porque el criterio es de este tiquete. `sp_Diagnosticos_ValidarCotizable` lo
 * redacta del lado del servidor.
 */
export const MENSAJE_NO_COTIZABLE = 'No se puede cotizar un diagnóstico rechazado.';

export const MENSAJE_MOTIVO_DE_RECHAZO_REQUERIDO = 'Debe indicar el motivo del rechazo del cliente.';

/**
 * Los estados desde los que se puede registrar el rechazo (§2.d del #58, que el issue no define).
 *
 * `'Finalizado'` porque el cliente rechaza algo que ya se le presentó, y **`'Aprobado'` también**
 * porque el cliente puede cambiar de opinión después de haber aprobado — y si no se permitiera, el
 * único camino sería un diagnóstico nuevo y se perdería la relación con el original.
 *
 * **No** desde `'Pendiente'` ni `'En revisión'`: ahí no hay nada que el cliente haya visto.
 */
export const ESTADOS_RECHAZABLES = ['finalizado', 'aprobado'];

export const esRechazable = (estado: string | null): boolean => ESTADOS_RECHAZABLES.includes((estado ?? '').toLowerCase());

/* --- #59: consulta --- */

/**
 * El «código» del criterio 1 del #59.
 *
 * **`Diagnosticos` no tiene `CodigoDiagnostico`.** Los consecutivos legibles existen en citas,
 * recepciones, órdenes, cotizaciones y facturas — **no en diagnósticos** (§2.a). Así que «código»
 * tiene que ser otra cosa, y había dos candidatos: el `DiagnosticoID` mostrado como identificador, o
 * **el código de la recepción**.
 *
 * Se eligió el de la recepción, porque es de donde nace el diagnóstico y es el número que el cliente
 * ya tiene anotado del #53. El `DiagnosticoID` se muestra al lado, chico, para poder referirse a un
 * diagnóstico concreto cuando una recepción tiene más de uno.
 *
 * **Inventar un consecutivo nuevo no era opción**: no hay columna donde guardarlo, y el patrón del
 * #49 necesita una.
 */
export const codigoDeDiagnostico = (codigoRecepcion: string, id: number): string => `${codigoRecepcion} · D${id}`;

/** Criterio 5 del #59. Con reintento en la pantalla, no en un toast. */
export const MENSAJE_CONSULTA_FALLIDA = 'No se pudieron cargar los diagnósticos, intente nuevamente.';

/** Los rangos que ofrece el filtro del criterio 2, con la misma convención que el #52. */
export const RANGOS_DE_DIAGNOSTICOS = [
    { clave: 'todo', etiqueta: 'Todas las fechas', dias: 0 },
    { clave: 'semana', etiqueta: 'Últimos 7 días', dias: 7 },
    { clave: 'mes', etiqueta: 'Últimos 30 días', dias: 30 },
    { clave: 'trimestre', etiqueta: 'Últimos 90 días', dias: 90 }
] as const;

export type ClaveDeRangoDeDiagnosticos = (typeof RANGOS_DE_DIAGNOSTICOS)[number]['clave'];
