/**
 * Literales del módulo de citas (#49 a #52), con el mismo criterio que los otros: los criterios
 * piden el texto exacto y dejarlos sueltos en el JSX hace que la próxima pantalla escriba otra
 * variante.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from './errores';

/** Criterio 4 del #49: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Cita registrada correctamente.';

/** Criterio 5 del #49: el fallo del alta, **conservando los datos** en el diálogo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo registrar la cita, intente nuevamente.';

export const MENSAJE_CITA_INEXISTENTE = 'La cita no existe.';

/** Los tres estados de la grilla, con el criterio que estrenó el #42. */
export const MENSAJE_SIN_CITAS = 'No hay citas registradas.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron citas con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar las citas, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de citas.';
export const MENSAJE_CATALOGOS_FALLIDOS = 'No se pudieron cargar los catálogos, intente nuevamente.';

/**
 * El estado en el que nace toda cita (criterio 4). Está acá como literal porque la pantalla lo
 * **muestra** —el diálogo dice en qué estado va a quedar— pero **no lo manda**: lo pone el
 * procedimiento, y el DTO lo rechaza.
 */
export const ESTADO_INICIAL = 'Programada';

/**
 * La duración por omisión que propone el diálogo, en minutos.
 *
 * La columna `DuracionEstimadaMin` admite NULL, pero la API la exige (§2.d del #49): el #51 la
 * necesita para calcular solapamientos y con `NULL` no puede validar nada. El diálogo la
 * propone para que el usuario no tenga que pensarla; lo que no puede es dejarla vacía.
 */
export const DURACION_POR_OMISION = 60;

/** Media jornada. Más que esto es un error de tipeo, no un turno. */
export const DURACION_MAXIMA = 480;

/**
 * Cuando el cliente elegido no tiene vehículos activos. Es un caso real y frecuente —un cliente
 * nuevo—, y sin este aviso el desplegable queda vacío sin explicar por qué.
 */
export const SIN_VEHICULOS_DEL_CLIENTE = 'Este cliente no tiene vehículos activos. Registre uno antes de agendar la cita.';

/** El color del tag de estado. Los seis que siembra `sp_Citas_SembrarEstados`. */
export const severidadDeEstado = (estado: string | null): 'success' | 'info' | 'warning' | 'danger' | null => {
    switch ((estado ?? '').toLowerCase()) {
        case 'atendida':
            return 'success';
        case 'confirmada':
            return 'info';
        case 'programada':
        case 'reprogramada':
            return 'warning';
        case 'cancelada':
        case 'cliente ausente':
            return 'danger';
        default:
            return null;
    }
};
