import { CatalogosDeVehiculos } from '@/types';

/**
 * Literales y catálogos del módulo de vehículos (#44 a #48), con el mismo criterio que
 * `data/clientes.ts`: los criterios piden el texto exacto, y dejarlos sueltos en el JSX
 * hace que la próxima pantalla escriba otra variante.
 *
 * Los que también redacta la API —`apps/api/src/modules/vehiculos/mensajes.ts` y
 * `sql/procedimientos/vehiculos.sql`— están copiados palabra por palabra.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from './errores';

/**
 * Criterio 4 del #44 y **regla de negocio 1**. El mismo texto que el 50402.
 *
 * No dice *cuál* de los dos está repetido porque el criterio pide este literal exacto. La
 * base no impone ninguna de las dos unicidades: `Vehiculos` tiene un solo índice, el de la
 * clave primaria.
 */
export const MENSAJE_PLACA_O_VIN_REPETIDO = 'Ya existe un vehículo con esa placa o VIN.';

/** Criterio 5 del #44: el literal del alta correcta. */
export const MENSAJE_ALTA_EXITOSA = 'Vehículo creado correctamente.';

/** El fallo del alta, con los datos conservados en el diálogo. */
export const MENSAJE_ALTA_FALLIDA = 'No se pudo guardar el vehículo, intente nuevamente.';

/** El 50403. */
export const MENSAJE_VEHICULO_INEXISTENTE = 'El vehículo no existe.';

/** El 50404: la regla del #41 —un cliente inactivo no se ofrece— aplicada por primera vez. */
export const MENSAJE_CLIENTE_INVALIDO = 'El cliente no existe o está inactivo.';

/* --- Los tres estados de la grilla, con el criterio que estrenó el #42 --- */

export const MENSAJE_SIN_VEHICULOS = 'No hay vehículos cargados.';
export const MENSAJE_SIN_COINCIDENCIAS = 'No se encontraron vehículos con ese criterio.';
export const MENSAJE_CARGA_FALLIDA = 'No se pudieron cargar los vehículos, intente nuevamente.';
export const MENSAJE_NO_SE_PUDO_LEER = 'No se pudo leer la lista de vehículos.';

/** Cuando los catálogos no se pudieron leer: sin ellos el diálogo no puede abrirse. */
export const MENSAJE_CATALOGOS_FALLIDOS = 'No se pudieron cargar los catálogos, intente nuevamente.';

/**
 * Semilla de catálogos del **modo mock**, con los mismos nombres que
 * `sp_Vehiculos_SembrarCatalogos` mete en la base.
 *
 * Está acá y no en `almacen.ts` porque no cambia: los catálogos los administra el #48, y
 * hasta entonces son de sólo lectura en las dos versiones. Los ids son estables para que la
 * semilla de vehículos pueda referenciarlos.
 *
 * Tiene **varios modelos por marca** a propósito: si no, el filtro del criterio 2 no se
 * puede ver funcionando.
 */
const MARCAS = ['Toyota', 'Nissan', 'Hyundai', 'Kia', 'Mitsubishi', 'Honda', 'Ford', 'Chevrolet', 'Suzuki', 'Mazda'];

const MODELOS: [string, string][] = [
    ['Toyota', 'Corolla'],
    ['Toyota', 'Hilux'],
    ['Toyota', 'RAV4'],
    ['Toyota', 'Yaris'],
    ['Nissan', 'Sentra'],
    ['Nissan', 'Frontier'],
    ['Nissan', 'Versa'],
    ['Nissan', 'X-Trail'],
    ['Hyundai', 'Elantra'],
    ['Hyundai', 'Tucson'],
    ['Hyundai', 'Accent'],
    ['Kia', 'Rio'],
    ['Kia', 'Sportage'],
    ['Kia', 'Picanto'],
    ['Mitsubishi', 'L200'],
    ['Mitsubishi', 'Montero'],
    ['Honda', 'Civic'],
    ['Honda', 'CR-V'],
    ['Ford', 'Ranger'],
    ['Ford', 'Escape'],
    ['Chevrolet', 'Aveo'],
    ['Chevrolet', 'Spark'],
    ['Suzuki', 'Swift'],
    ['Suzuki', 'Vitara'],
    ['Mazda', 'Mazda 3'],
    ['Mazda', 'CX-5']
];

const TIPOS = ['Sedán', 'Hatchback', 'SUV', 'Pick-up', 'Panel', 'Microbús', 'Camión', 'Motocicleta'];
const COMBUSTIBLES = ['Gasolina', 'Diésel', 'Híbrido', 'Eléctrico', 'Gas LPG'];
const CATEGORIAS = ['Liviano', 'Pesado', 'Carga', 'Transporte público', 'Especial'];

const numerar = (nombres: string[]) => nombres.map((nombre, indice) => ({ id: indice + 1, nombre, activo: true }));

export const CATALOGOS_DE_VEHICULOS: CatalogosDeVehiculos = {
    marcas: numerar(MARCAS),
    modelos: MODELOS.map(([marca, nombre], indice) => ({
        id: indice + 1,
        nombre,
        marcaId: MARCAS.indexOf(marca) + 1,
        activo: true
    })),
    tipos: numerar(TIPOS),
    combustibles: numerar(COMBUSTIBLES),
    categorias: numerar(CATEGORIAS)
};

/** El nombre de una opción por su id, para armar la fila que devuelve el mock. */
export const nombreDeCatalogo = (opciones: { id: number; nombre: string }[], id: number): string | null => opciones.find((opcion) => opcion.id === id)?.nombre ?? null;

/* --- #45: edición, estado y borrado --- */

/**
 * Criterio 2 del #45, **literal exacto**. En los dos sentidos —activar y desactivar—, igual
 * que el #41 hizo con clientes: el criterio dice «cuando cambia el estado» y no «cuando lo
 * desactiva».
 */
export const CONFIRMAR_CAMBIO_DE_ESTADO = '¿Desea cambiar el estado de este vehículo?';

/** La segunda línea del mismo diálogo, para que el literal del criterio quede exacto. */
export const DETALLE_CAMBIO_DE_ESTADO = 'Desactivar no borra nada: sus órdenes, recepciones y citas siguen visibles. Sólo deja de ofrecerse para operaciones nuevas.';

/**
 * Criterio 5 del #45. **No es el literal del alta** (`MENSAJE_ALTA_FALLIDA`): son dos textos
 * y cada criterio pide el suyo.
 */
export const MENSAJE_ACTUALIZACION_FALLIDA = 'No se pudo actualizar el vehículo, intente nuevamente.';

export const MENSAJE_ESTADO_FALLIDO = 'No se pudo cambiar el estado del vehículo, intente nuevamente.';

/**
 * Criterio 4 del #45. Contra la API el texto que se muestra es el que redacta
 * `sp_Vehiculos_Eliminar`, que además del literal trae **qué** hay asociado —sobre las
 * **cuatro** tablas que referencian a `Vehiculos`, no las dos que nombra el criterio—; éste
 * es el respaldo y el que usa el mock.
 */
export const MENSAJE_VEHICULO_CON_INFORMACION = 'No se puede eliminar: el vehículo tiene información asociada.';

export const MENSAJE_BORRADO_FALLIDO = 'No se pudo eliminar el vehículo, intente nuevamente.';

/* --- #47: historial del vehículo --- */

/**
 * Criterio 3 del #47, **literal exacto**. Y es el estado que se va a ver **casi siempre**:
 * los módulos de órdenes, diagnósticos y recepciones son de fases posteriores, así que un
 * vehículo sin historial es el caso normal, no el raro.
 */
export const MENSAJE_SIN_HISTORIAL = 'Este vehículo aún no tiene servicios registrados.';

/** Criterio 5 del #47. Con reintento en la pantalla, no en un toast. */
export const MENSAJE_HISTORIAL_FALLIDO = 'No se pudo cargar el historial, intente nuevamente.';

/** Cuando falta `ordenes/consultar`: no es un fallo, es «esta información no es para vos». */
export const HISTORIAL_SIN_PERMISO = 'No tiene permiso para consultar el historial de órdenes.';

/**
 * El rótulo de la columna del criterio 4. Dice **precio aplicado** y no «precio» a secas,
 * para que nadie lo confunda con el vigente del catálogo: son dos números distintos y el
 * criterio pide justo el histórico.
 */
export const ETIQUETA_PRECIO_APLICADO = 'Precio aplicado';

/** Los vacíos de cada bloque del historial, propios y no uno genérico. */
export const SIN_DIAGNOSTICOS = 'Este vehículo no tiene diagnósticos registrados.';
export const SIN_KILOMETRAJES = 'No hay kilometrajes registrados. Se anotan al recibir el vehículo.';
