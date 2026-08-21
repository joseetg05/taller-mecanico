import { DefinicionDeCatalogo } from '@/types';

/**
 * Literales y definiciones del módulo de catálogos de vehículos (#48).
 *
 * Los tres primeros los redacta también `apps/api/src/modules/catalogos-vehiculos/mensajes.ts`
 * y `sql/procedimientos/catalogos-vehiculos.sql`: tres copias palabra por palabra.
 */

/** Criterio 3, primera mitad. */
export const MENSAJE_NOMBRE_REQUERIDO = 'Debe ingresar el nombre.';

/**
 * Criterio 3, segunda mitad. En modelos la comparación es **dentro de la marca** (criterio 2),
 * pero el literal es el mismo porque el criterio pide este texto exacto y no distingue.
 */
export const MENSAJE_NOMBRE_REPETIDO = 'Ya existe un registro con ese nombre.';

/** Criterio 4, respaldo. El que se muestra es el del procedimiento, que trae el detalle. */
export const MENSAJE_REGISTRO_EN_USO = 'No se puede eliminar: el registro está asociado a información histórica.';

export const MENSAJE_REGISTRO_INEXISTENTE = 'El registro no existe.';
export const MENSAJE_MARCA_REQUERIDA = 'Debe seleccionar la marca del modelo.';

/** Confirmación del cambio de estado, con el mismo criterio que el #41 y el #45. */
export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de este registro?';

/**
 * La segunda línea del diálogo. Dice exactamente qué significa desactivar acá, que es el
 * criterio 5: deja de ofrecerse en las altas y **sigue** donde ya se usa.
 */
export const DETALLE_CAMBIO_DE_ESTADO = 'Un registro inactivo deja de ofrecerse al registrar vehículos nuevos, pero sigue mostrándose en los que ya lo usan.';

export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los catálogos, intente nuevamente.';
export const MENSAJE_GUARDADO_FALLIDO = 'No se pudo guardar el registro, intente nuevamente.';
export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado del registro, intente nuevamente.';
export const MENSAJE_BORRADO_FALLIDO = 'No se pudo eliminar el registro, intente nuevamente.';
export const MENSAJE_SIN_ELEMENTOS = 'Este catálogo no tiene registros.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron registros con ese criterio.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer el catálogo.';

/**
 * Las cinco pestañas, para el **modo mock** y como respaldo si `GET /catalogos-vehiculos`
 * falla: la pantalla no puede quedarse sin pestañas por una petición perdida.
 *
 * Contra la API las definiciones vienen del servidor, así que agregar un catálogo allá lo hace
 * aparecer acá sin tocar esta lista.
 */
export const DEFINICIONES_DE_CATALOGO: DefinicionDeCatalogo[] = [
    { clave: 'marcas', titulo: 'Marcas', etiqueta: 'Marca', exigeMarca: false },
    { clave: 'modelos', titulo: 'Modelos', etiqueta: 'Modelo', exigeMarca: true },
    { clave: 'tipos', titulo: 'Tipos de vehículo', etiqueta: 'Tipo de vehículo', exigeMarca: false },
    { clave: 'combustibles', titulo: 'Tipos de combustible', etiqueta: 'Tipo de combustible', exigeMarca: false },
    { clave: 'categorias', titulo: 'Categorías', etiqueta: 'Categoría', exigeMarca: false }
];
