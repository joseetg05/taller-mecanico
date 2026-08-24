/**
 * Modelo de permisos del front.
 *
 * Un rol tiene una lista explícita de claves del catálogo (`Permisos.Nombre`), con
 * formato `modulo/accion`:
 *
 *     ['inicio/consultar', 'usuarios/modificar', 'citas/cancelar']
 *
 * No hay niveles. El modelo anterior de tres niveles por módulo (sin acceso / solo
 * lectura / edición) sólo podía expresar `modulo/consultar` y `modulo/modificar`, así
 * que dejaba fuera de la interfaz 20 de los 43 permisos del catálogo (`citas/cancelar`,
 * `diagnosticos/aprobar`, `ventas/anular`...). Ahora la pantalla de roles marca
 * casillas sobre el catálogo real y acá sólo se pregunta por claves concretas.
 *
 * El catálogo vive en la base: este archivo NO lo enumera. Lo único que enumera son
 * los módulos que tienen pantalla propia, porque de eso depende el menú y la guarda de
 * rutas.
 */

export interface Modulo {
    /** Prefijo de las claves de permiso del módulo. */
    modulo: string;
    /** Título en el menú y en el diálogo de roles. */
    etiqueta: string;
    /** Ruta de Next.js que protege el módulo. */
    ruta: string;
}

/** Módulos con pantalla construida. El catálogo de permisos cubre bastantes más. */
export const MODULOS: Modulo[] = [
    { modulo: 'inicio', etiqueta: 'Dashboard', ruta: '/' },
    { modulo: 'usuarios', etiqueta: 'Usuarios', ruta: '/usuarios' },
    { modulo: 'roles', etiqueta: 'Roles y permisos', ruta: '/roles' },
    { modulo: 'permisos', etiqueta: 'Catálogo de permisos', ruta: '/permisos' },
    // El módulo lo estrena la #40. Los permisos ya existían en el catálogo desde la #22.
    { modulo: 'clientes', etiqueta: 'Clientes', ruta: '/clientes' },
    // El módulo lo estrena el #44. Los permisos ya existían en el catálogo desde el #22,
    // menos `vehiculos/desactivar`, que el #44 agregó (ver §2.d de su documento).
    { modulo: 'vehiculos', etiqueta: 'Vehículos', ruta: '/vehiculos' },
    // El módulo y sus tres claves de permiso los estrena el #48 (§2.f de su documento).
    { modulo: 'catalogos', etiqueta: 'Catálogos de vehículos', ruta: '/catalogos-vehiculos' },
    /*
     * Revisión general en vivo posterior al bloque #121-#136: esta entrada decía
     * `modulo: 'tipos-identificaciones'`, pero la pantalla (`usePermisos('catalogos')`, ver
     * `app/(main)/tipos-identificaciones/page.tsx`), el menú (`AppMenu.tsx`, mismo `modulo:
     * 'catalogos'`) y el backend (`@RequierePermiso('catalogos/consultar')`) todos usan `catalogos`
     * — es el mismo catálogo de apoyo que las marcas/modelos de vehículos. Con el nombre viejo, la
     * guarda de rutas (`GuardaDeAcceso.tsx`) exigía el permiso inexistente
     * `tipos-identificaciones/consultar` y mandaba a cualquiera, incluido `admin`, a
     * `/auth/access` — el menú mostraba el enlace pero la pantalla siempre rechazaba.
     */
    { modulo: 'catalogos', etiqueta: 'Tipos de identificación', ruta: '/tipos-identificaciones' },
    // El módulo lo estrena el #49. Los permisos `citas/*` ya existían en el catálogo (#22).
    { modulo: 'citas', etiqueta: 'Citas', ruta: '/citas' },
    // El módulo y sus dos claves de permiso los estrena el #53 (§2.e de su documento).
    { modulo: 'recepciones', etiqueta: 'Recepciones', ruta: '/recepciones' },
    // El módulo lo estrena el #55. `diagnosticos/modificar` lo agrega ese mismo tiquete (§2.d).
    { modulo: 'diagnosticos', etiqueta: 'Diagnósticos', ruta: '/diagnosticos' },
    // El módulo y sus cuatro claves de permiso los estrena el #60 (§2.a de su documento).
    { modulo: 'cotizaciones', etiqueta: 'Cotizaciones', ruta: '/cotizaciones' },
    /*
     * El módulo lo estrena el #65. Las claves `ordenes/*` **ya existían** en el catálogo desde el
     * #22, pero no estaban asignadas a ningún rol operativo: eso lo hace `ordenes.sql`.
     */
    { modulo: 'ordenes', etiqueta: 'Órdenes de trabajo', ruta: '/ordenes' },
    /*
     * El módulo y sus **cuatro claves de permiso** los estrena el #73 (§2.e de su documento): antes no
     * había ninguna clave `empleados/*` y el `GET` usaba `usuarios/consultar`, un atajo del #49.
     */
    { modulo: 'empleados', etiqueta: 'Empleados', ruta: '/empleados' },
    /*
     * El módulo y sus **dos claves** los estrena el #79 (§2.a de su documento): el catálogo no tenía
     * ninguna clave `servicios/*`, y `modificar-precio` es distinta de `modificar` a propósito.
     */
    { modulo: 'servicios', etiqueta: 'Servicios', ruta: '/servicios' },
    /*
     * El módulo y sus dos claves los estrena el #83 (§2 de su documento): el catálogo no tenía ninguna
     * clave `productos/*`. El #82 es su dueño y lo extiende.
     */
    { modulo: 'productos', etiqueta: 'Productos', ruta: '/productos' },
    /*
     * El módulo lo estrena el #86. Las claves `inventario/consultar` y `inventario/ajustar` **ya
     * existían** desde el #22; `inventario/bodegas` la agrega ese tiquete.
     */
    { modulo: 'inventario', etiqueta: 'Inventario', ruta: '/inventario/bodegas' },
    /*
     * El módulo de pantalla lo estrena el #113, y con él la clave `pagos/consultar`: hasta ahora la
     * única clave de pagos era `pagos/registrar`. Estar acá es lo que oculta la opción del menú **y**
     * cierra la ruta (criterio 4); el 403 de la API es la otra mitad.
     */
    { modulo: 'pagos', etiqueta: 'Pagos', ruta: '/pagos' },
    /*
     * El módulo y sus **tres claves** los estrena el #114: el catálogo no tenía ninguna clave del
     * módulo de garantías. `garantias/resolver` la usa el #117.
     */
    { modulo: 'garantias', etiqueta: 'Garantías', ruta: '/garantias' }
];

/**
 * Nombre legible de cada módulo del catálogo, para agrupar el diálogo de roles.
 *
 * Un módulo que todavía no esté acá no rompe nada: `etiquetaDeModulo` cae en el propio
 * prefijo capitalizado. La lista se completa a medida que se agregan permisos.
 */
const ETIQUETAS_DE_MODULO: Record<string, string> = {
    inicio: 'Inicio',
    usuarios: 'Usuarios',
    roles: 'Roles',
    permisos: 'Permisos',
    clientes: 'Clientes',
    vehiculos: 'Vehículos',
    catalogos: 'Catálogos de vehículos',
    citas: 'Citas',
    recepciones: 'Recepciones',
    diagnosticos: 'Diagnósticos',
    cotizaciones: 'Cotizaciones',
    ordenes: 'Órdenes de trabajo',
    empleados: 'Empleados',

    servicios: 'Servicios',

    productos: 'Productos',
    inventario: 'Inventario',
    compras: 'Compras',
    ventas: 'Ventas',
    facturas: 'Facturas',
    pagos: 'Pagos',
    garantias: 'Garantías',
    reportes: 'Reportes'
};

export const etiquetaDeModulo = (modulo: string): string => ETIQUETAS_DE_MODULO[modulo] ?? modulo.charAt(0).toUpperCase() + modulo.slice(1);

/** `usuarios/modificar` -> `usuarios`. */
export const moduloDeClave = (clave: string): string => clave.split('/')[0] ?? '';

/** `usuarios/modificar` -> `modificar`. */
export const accionDeClave = (clave: string): string => clave.split('/')[1] ?? '';

export const claveConsultar = (modulo: string) => `${modulo}/consultar`;
export const claveModificar = (modulo: string) => `${modulo}/modificar`;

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

/**
 * Primera pantalla que el usuario puede ver, en el orden del menú (criterio 5 de la
 * #26: "el panel principal correspondiente al rol").
 *
 * Con permisos por módulo no hay un panel por rol, así que el panel que corresponde es
 * el primero al que el rol da acceso: `/` si tiene `inicio/consultar`, y si no la
 * primera de `/usuarios`, `/roles`, `/permisos` que le toque.
 *
 * `null` significa que no puede ver ninguna pantalla del layout principal: mandarlo a
 * `/` sería un rebote seguro contra `GuardaDeAcceso`, así que quien llama lo lleva a
 * `/auth/access`.
 */
export function rutaInicial(permisos: string[] | null | undefined): string | null {
    return MODULOS.find((modulo) => puedeVer(permisos, modulo.modulo))?.ruta ?? null;
}

/** Claves de un rol, tolerando el nulo mientras se resuelve la sesión. */
export const clavesDelRol = (permisos?: string[] | null): string[] => permisos ?? [];

export const tienePermiso = (permisos: string[] | null | undefined, clave: string): boolean => clavesDelRol(permisos).includes(clave);

/**
 * Lectura y edición de un módulo, para las guardas y los botones de las pantallas.
 *
 * `modificar` no implica `consultar`: las dos claves se otorgan por separado en el
 * catálogo, así que la pantalla de roles marca las dos cuando corresponde y acá no se
 * infiere ninguna jerarquía.
 */
export const puedeVer = (permisos: string[] | null | undefined, modulo: string) => tienePermiso(permisos, claveConsultar(modulo));
export const puedeEditar = (permisos: string[] | null | undefined, modulo: string) => tienePermiso(permisos, claveModificar(modulo));

/**
 * Sin estas dos claves nadie puede volver a repartir accesos: son las que protege el
 * criterio 5 cuando alguien edita su propio rol.
 */
export const CLAVES_DE_ADMINISTRACION = [claveModificar('roles'), claveModificar('permisos')];

/**
 * Orden estable de las claves: por módulo y dentro por acción, alfabético. Dos
 * ediciones equivalentes producen exactamente la misma lista, así que comparar dos
 * roles o mostrar sus permisos no depende del orden en que se marcaron las casillas.
 */
export function ordenarClaves(claves: string[]): string[] {
    return Array.from(new Set(claves.map((clave) => clave.trim()).filter(Boolean))).sort((a, b) => moduloDeClave(a).localeCompare(moduloDeClave(b)) || accionDeClave(a).localeCompare(accionDeClave(b)));
}
