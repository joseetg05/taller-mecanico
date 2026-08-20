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
