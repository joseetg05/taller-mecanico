/**
 * Catálogo de pantallas del sistema.
 *
 * Cada rol guarda las pantallas a las que tiene acceso en UN SOLO campo de texto,
 * con las claves separadas por coma. Ejemplo del campo `pantallas` de un rol:
 *
 *     usuarios/lista,usuarios/registrar
 *
 * En la UI se editan como casillas agrupadas por módulo; al guardar se unen con
 * `pantallasACsv()` y al abrir se separan con `csvAPantallas()`.
 *
 * Al agregar un módulo nuevo hay que sumarlo acá y en `layout/AppMenu.tsx`.
 */

export interface Pantalla {
    /** Clave que se persiste en el CSV del rol. Formato: `modulo/pantalla`. */
    clave: string;
    /** Texto que ve el usuario en la grilla de permisos. */
    etiqueta: string;
    /** Ruta de Next.js que protege esta pantalla. */
    ruta: string;
}

export interface ModuloPantallas {
    /** Prefijo de las claves del módulo. */
    modulo: string;
    /** Título del grupo en la UI de permisos. */
    etiqueta: string;
    pantallas: Pantalla[];
}

export const CATALOGO_PANTALLAS: ModuloPantallas[] = [
    {
        modulo: 'inicio',
        etiqueta: 'Inicio',
        pantallas: [{ clave: 'inicio/dashboard', etiqueta: 'Dashboard', ruta: '/' }]
    },
    {
        modulo: 'usuarios',
        etiqueta: 'Usuarios',
        pantallas: [
            { clave: 'usuarios/lista', etiqueta: 'Lista de usuarios', ruta: '/usuarios' },
            { clave: 'usuarios/registrar', etiqueta: 'Registrar / editar usuario', ruta: '/usuarios/registrar' }
        ]
    },
    {
        modulo: 'roles',
        etiqueta: 'Roles y permisos',
        pantallas: [
            { clave: 'roles/lista', etiqueta: 'Lista de roles', ruta: '/roles' },
            { clave: 'roles/registrar', etiqueta: 'Registrar / editar rol', ruta: '/roles/registrar' }
        ]
    }
];

/** Todas las pantallas del catálogo, aplanadas y en el orden en que se declararon. */
export const TODAS_LAS_PANTALLAS: Pantalla[] = CATALOGO_PANTALLAS.flatMap((modulo) => modulo.pantallas);

/** Todas las claves válidas. Útil para el rol Administrador. */
export const TODAS_LAS_CLAVES: string[] = TODAS_LAS_PANTALLAS.map((pantalla) => pantalla.clave);

/**
 * Une las claves seleccionadas en el campo único que se persiste.
 * Descarta vacíos y repetidos, y respeta el orden del catálogo para que el
 * valor guardado sea estable (dos ediciones equivalentes producen el mismo texto).
 */
export function pantallasACsv(claves: string[]): string {
    const seleccionadas = new Set(claves.map((clave) => clave.trim()).filter(Boolean));

    return TODAS_LAS_CLAVES.filter((clave) => seleccionadas.has(clave)).join(',');
}

/**
 * Separa el campo único en la lista de claves. Tolera espacios, comas de más
 * y valores nulos (roles viejos o recién creados).
 */
export function csvAPantallas(csv?: string | null): string[] {
    if (!csv) {
        return [];
    }

    const claves = csv
        .split(',')
        .map((clave) => clave.trim())
        .filter(Boolean);

    return Array.from(new Set(claves));
}

/** Busca una pantalla por su clave. */
export function buscarPantalla(clave: string): Pantalla | undefined {
    return TODAS_LAS_PANTALLAS.find((pantalla) => pantalla.clave === clave);
}

/**
 * Busca la pantalla que corresponde a una ruta. Prefiere la coincidencia exacta
 * y si no encuentra, la ruta más específica que sea prefijo (ej. `/usuarios/registrar`
 * cuando se navega a `/usuarios/registrar/7`).
 */
export function buscarPantallaPorRuta(ruta: string): Pantalla | undefined {
    const exacta = TODAS_LAS_PANTALLAS.find((pantalla) => pantalla.ruta === ruta);
    if (exacta) {
        return exacta;
    }

    return TODAS_LAS_PANTALLAS.filter((pantalla) => pantalla.ruta !== '/' && ruta.startsWith(`${pantalla.ruta}/`)).sort((a, b) => b.ruta.length - a.ruta.length)[0];
}

/**
 * Descarta claves que ya no existen en el catálogo. Se usa al leer un rol viejo,
 * para no arrastrar permisos de pantallas que se renombraron o eliminaron.
 */
export function filtrarClavesValidas(claves: string[]): string[] {
    return claves.filter((clave) => TODAS_LAS_CLAVES.includes(clave));
}

/** Indica si un rol (por su campo CSV) tiene acceso a una pantalla. */
export function tieneAcceso(csvDelRol: string | null | undefined, clave: string): boolean {
    return csvAPantallas(csvDelRol).includes(clave);
}
