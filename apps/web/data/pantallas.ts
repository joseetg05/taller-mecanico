/**
 * Catálogo de módulos y niveles de acceso.
 *
 * Cada módulo es UNA pantalla que resuelve alta, edición y baja en el mismo lugar.
 * Lo que cambia entre roles es el NIVEL: sin acceso, solo lectura o edición.
 *
 * El rol guarda sus permisos en UN SOLO campo separado por coma, con una clave
 * por nivel otorgado:
 *
 *     usuarios/consultar,usuarios/modificar,roles/consultar
 *
 * Las claves son las del catálogo real de la tabla `Permisos`
 * (`apps/api/src/config/catalogo-permisos.ts`): `consultar` para lectura y
 * `modificar` para edición. Así el CSV que viaja al back se resuelve contra
 * permisos ya sembrados y no se dan de alta claves fuera de catálogo.
 *
 * `edicion` siempre implica `consultar`, así que se persisten las dos claves:
 * cualquier guarda que pregunte por lectura funciona sin conocer la jerarquía.
 */

export type NivelAcceso = 'ninguno' | 'lectura' | 'edicion';

export interface Modulo {
    /** Prefijo de las claves. */
    modulo: string;
    /** Título en la UI de permisos y en el menú. */
    etiqueta: string;
    /** Ruta de Next.js que protege el módulo. */
    ruta: string;
    /** `false` para módulos de consulta pura, como el dashboard. */
    permiteEdicion: boolean;
}

export const MODULOS: Modulo[] = [
    { modulo: 'inicio', etiqueta: 'Dashboard', ruta: '/', permiteEdicion: false },
    { modulo: 'usuarios', etiqueta: 'Usuarios', ruta: '/usuarios', permiteEdicion: true },
    { modulo: 'roles', etiqueta: 'Roles y permisos', ruta: '/roles', permiteEdicion: true },
    { modulo: 'permisos', etiqueta: 'Catálogo de permisos', ruta: '/permisos', permiteEdicion: true }
];

/** Opciones del selector de nivel en la pantalla de roles. */
export const NIVELES: { valor: NivelAcceso; etiqueta: string }[] = [
    { valor: 'ninguno', etiqueta: 'Sin acceso' },
    { valor: 'lectura', etiqueta: 'Solo lectura' },
    { valor: 'edicion', etiqueta: 'Edición' }
];

export const claveVer = (modulo: string) => `${modulo}/consultar`;
export const claveEditar = (modulo: string) => `${modulo}/modificar`;

export const buscarModulo = (modulo: string) => MODULOS.find((item) => item.modulo === modulo);

/**
 * Módulo que corresponde a una ruta. Prefiere el match exacto y si no, la ruta más
 * específica que sea prefijo (ej. `/usuarios` cuando se navega a `/usuarios/8`).
 * `/` queda fuera del match por prefijo porque capturaría todo.
 */
export function moduloDeRuta(ruta: string): Modulo | undefined {
    const exacto = MODULOS.find((item) => item.ruta === ruta);
    if (exacto) {
        return exacto;
    }

    return MODULOS.filter((item) => item.ruta !== '/' && ruta.startsWith(`${item.ruta}/`)).sort((a, b) => b.ruta.length - a.ruta.length)[0];
}

/** Separa el campo único en claves. Tolera espacios, comas de más, nulos y duplicados. */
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

/**
 * Une las claves en el campo único. Respeta el orden del catálogo (módulo, y dentro
 * ver antes que editar) para que el valor guardado sea estable: dos ediciones
 * equivalentes producen exactamente el mismo texto.
 */
export function pantallasACsv(claves: string[]): string {
    const otorgadas = new Set(claves.map((clave) => clave.trim()).filter(Boolean));
    const ordenadas: string[] = [];

    MODULOS.forEach((item) => {
        if (otorgadas.has(claveVer(item.modulo))) {
            ordenadas.push(claveVer(item.modulo));
        }

        if (item.permiteEdicion && otorgadas.has(claveEditar(item.modulo))) {
            ordenadas.push(claveEditar(item.modulo));
        }
    });

    return ordenadas.join(',');
}

/** Nivel que tiene un rol sobre un módulo. */
export function nivelDeAcceso(csvDelRol: string | null | undefined, modulo: string): NivelAcceso {
    const claves = csvAPantallas(csvDelRol);

    if (claves.includes(claveEditar(modulo))) {
        return 'edicion';
    }

    if (claves.includes(claveVer(modulo))) {
        return 'lectura';
    }

    return 'ninguno';
}

export const puedeVer = (csvDelRol: string | null | undefined, modulo: string) => nivelDeAcceso(csvDelRol, modulo) !== 'ninguno';
export const puedeEditar = (csvDelRol: string | null | undefined, modulo: string) => nivelDeAcceso(csvDelRol, modulo) === 'edicion';

/** Estado que edita la pantalla de roles: un nivel por módulo. */
export type NivelesPorModulo = Record<string, NivelAcceso>;

export function nivelesDesdeCsv(csvDelRol: string | null | undefined): NivelesPorModulo {
    return MODULOS.reduce<NivelesPorModulo>((acumulado, item) => {
        acumulado[item.modulo] = nivelDeAcceso(csvDelRol, item.modulo);
        return acumulado;
    }, {});
}

/**
 * Arma el campo único a partir de los niveles elegidos. `edicion` agrega también
 * la clave de lectura, y las claves de módulos que ya no existen se descartan solas
 * porque se reconstruye desde el catálogo.
 */
export function nivelesACsv(niveles: NivelesPorModulo): string {
    const claves: string[] = [];

    MODULOS.forEach((item) => {
        const nivel = niveles[item.modulo] ?? 'ninguno';

        if (nivel === 'ninguno') {
            return;
        }

        claves.push(claveVer(item.modulo));

        if (nivel === 'edicion' && item.permiteEdicion) {
            claves.push(claveEditar(item.modulo));
        }
    });

    return pantallasACsv(claves);
}

/** Todas las claves posibles. Útil para el rol Administrador. */
export const TODAS_LAS_CLAVES: string[] = MODULOS.flatMap((item) => (item.permiteEdicion ? [claveVer(item.modulo), claveEditar(item.modulo)] : [claveVer(item.modulo)]));
