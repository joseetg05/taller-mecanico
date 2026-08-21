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

/* --- #50: estados de la cita --- */

/** Criterio 3 del #50, **literal exacto**. */
export const CONFIRMAR_CANCELACION = '¿Desea cancelar esta cita?';

/** Criterio 4 del #50, **literal exacto**. Lo redacta también `sp_Citas_ValidarTransicion`. */
export const MENSAJE_NO_REPROGRAMABLE = 'No se puede reprogramar una cita atendida o cancelada.';

/** Criterio 5 del #50: el literal del cambio correcto. */
export const MENSAJE_ESTADO_ACTUALIZADO = 'Estado de la cita actualizado.';

export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado de la cita, intente nuevamente.';
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar la cita, intente nuevamente.';

/** Criterio 3: el motivo es obligatorio y no puede ser una letra suelta. */
export const MENSAJE_MOTIVO_REQUERIDO = 'Debe indicar el motivo de la cancelación.';
export const MENSAJE_FECHA_REQUERIDA = 'Debe indicar la nueva fecha y hora para reprogramar la cita.';

/**
 * Los dos estados terminales. **La regla la impone el procedimiento**
 * (`sp_Citas_ValidarTransicion`): esto sólo decide qué botones se ofrecen, porque ofrecer una
 * acción que va a fallar es peor que no ofrecerla. Esconder el botón no es la seguridad —un
 * `PATCH` a mano lo intenta igual y recibe un 409—.
 */
export const ESTADOS_TERMINALES = ['atendida', 'cancelada'];

export const esTerminal = (estado: string | null): boolean => ESTADOS_TERMINALES.includes((estado ?? '').toLowerCase());

/**
 * Las transiciones que la pantalla ofrece, **espejo de la tabla de
 * `sp_Citas_ValidarTransicion`**. Están duplicadas a propósito y hay que mantenerlas alineadas:
 * la del procedimiento es la que manda, ésta sólo evita ofrecer lo que va a fallar.
 *
 * `'Cliente ausente'` **no es terminal**: el cliente no vino, pero puede volver a agendar.
 */
export const TRANSICIONES_PERMITIDAS: Record<string, string[]> = {
    programada: ['Confirmada', 'Atendida', 'Reprogramada', 'Cancelada', 'Cliente ausente'],
    confirmada: ['Atendida', 'Reprogramada', 'Cancelada', 'Cliente ausente'],
    reprogramada: ['Confirmada', 'Atendida', 'Reprogramada', 'Cancelada', 'Cliente ausente'],
    'cliente ausente': ['Reprogramada', 'Cancelada'],
    atendida: [],
    cancelada: []
};

export const transicionesDe = (estado: string | null): string[] => TRANSICIONES_PERMITIDAS[(estado ?? '').toLowerCase()] ?? [];

/* --- #51: disponibilidad del mecánico --- */

/**
 * Criterio 2 del #51, **literal exacto**. Lo redacta también `sp_Citas_ValidarDisponibilidad`,
 * que lo manda seguido del detalle de con cuál cita choca — el criterio pide este texto, así que
 * el detalle va **además** y no en lugar de.
 */
export const MENSAJE_MECANICO_OCUPADO = 'El mecánico ya tiene una cita asignada en ese horario.';

/** Cuando la consulta de disponibilidad dice que el horario está libre. */
export const MENSAJE_HORARIO_LIBRE = 'El mecánico está libre en ese horario.';

/**
 * Lo que el criterio 5 reconoce y hay que decir en la pantalla: **el esquema no tiene tabla de
 * espacios ni áreas de trabajo**, así que la validación cubre sólo al mecánico. Sin este aviso,
 * alguien puede creer que el sistema garantiza que hay una bahía libre.
 */
export const AVISO_SIN_ESPACIOS = 'Se valida solo la agenda del mecánico. El sistema no controla la disponibilidad de espacios o bahías.';

/* --- #52: la agenda --- */

/** Criterio 5 del #52. Con reintento en la pantalla, no en un toast. */
export const MENSAJE_AGENDA_FALLIDA = 'No se pudo cargar la agenda, intente nuevamente.';

export const MENSAJE_SIN_CITAS_EN_RANGO = 'No hay citas en el rango seleccionado.';

/**
 * Criterio 3: las citas canceladas y con cliente ausente se **diferencian visualmente**.
 *
 * No alcanza con el color del tag —que ya lo distingue— porque el criterio pide diferenciar **la
 * cita**, no su estado: en una agenda con veinte filas, un tag rojo entre otros se pierde. Así
 * que la fila entera va atenuada y con el texto tachado, que es lo que se lee de un vistazo como
 * «esto no va a pasar».
 */
export const esCitaInactiva = (estado: string | null): boolean => ['cancelada', 'cliente ausente'].includes((estado ?? '').toLowerCase());

/**
 * Los rangos que ofrece el filtro del criterio 2, como atajos.
 *
 * El rango es **cerrado-abierto** —`>= desde`, `< hasta`— que es lo que hace que «hoy» sea de
 * medianoche a medianoche sin tener que pensar en el último milisegundo del día. Es la misma
 * convención del procedimiento.
 */
export const RANGOS_DE_AGENDA = [
    { clave: 'hoy', etiqueta: 'Hoy', dias: 1 },
    { clave: 'semana', etiqueta: 'Próximos 7 días', dias: 7 },
    { clave: 'mes', etiqueta: 'Próximos 30 días', dias: 30 },
    { clave: 'todo', etiqueta: 'Todas', dias: 0 }
] as const;

export type ClaveDeRango = (typeof RANGOS_DE_AGENDA)[number]['clave'];

/** Medianoche local del día de `fecha`. El inicio del rango cerrado-abierto. */
export const inicioDelDia = (fecha: Date): Date => {
    const copia = new Date(fecha);
    copia.setHours(0, 0, 0, 0);

    return copia;
};

/** La clave de agrupación por día: `'2026-09-01'`. En hora **local**, no UTC. */
export const claveDelDia = (iso: string | null): string => {
    if (!iso) {
        return 'sin-fecha';
    }

    const fecha = new Date(iso);
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');

    return `${fecha.getFullYear()}-${mes}-${dia}`;
};

/** El encabezado de un día en la agenda: `'martes 1 de septiembre de 2026'`. */
export const etiquetaDelDia = (iso: string | null): string =>
    iso ? new Date(iso).toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Sin fecha';

/** Sólo la hora: `'09:00'`. Es lo que se muestra dentro de un día ya agrupado. */
export const soloHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

/** El final del bloque de una cita, para dibujar `09:00 – 10:00`. */
export const horaDeFin = (iso: string | null, duracionMin: number | null): string => {
    if (!iso) {
        return '—';
    }

    return soloHora(new Date(new Date(iso).getTime() + (duracionMin ?? 60) * 60000).toISOString());
};
