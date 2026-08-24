import { Cliente, ContactoDelProveedor, Empleado, Permiso, ProductoDelProveedor, Proveedor, Rol, TipoIdentificacion, Usuario, Vehiculo } from '@/types';
import { TIPOS_IDENTIFICACIONES_SEMILLA } from '../../data/tipos-identificaciones';
import { CATALOGO_PERMISOS } from '../../data/catalogo-permisos';
import { ROLES_DE_SEMILLA } from '../../data/roles-semilla';
import { ordenarClaves } from '../../data/permisos';
import { sesionGuardada } from './sesionGuardada';

/**
 * Acceso a `localStorage` con la semilla inicial. Es el back-end temporal hasta que
 * exista la API: sólo lo usan los servicios de `services/local/`.
 */

export const CLAVE_USUARIOS = 'taller.usuarios';
export const CLAVE_ROLES = 'taller.roles';
export const CLAVE_EMPLEADOS = 'taller.empleados';
export const CLAVE_PERMISOS = 'taller.permisos';
export const CLAVE_CLIENTES = 'taller.clientes';
export const CLAVE_VEHICULOS = 'taller.vehiculos';
export const CLAVE_USUARIOS = 'taller.usuarios';
export const CLAVE_ROLES = 'taller.roles';
export const CLAVE_EMPLEADOS = 'taller.empleados';
export const CLAVE_PERMISOS = 'taller.permisos';
export const CLAVE_CLIENTES = 'taller.clientes';
export const CLAVE_VEHICULOS = 'taller.vehiculos';
export const CLAVE_TIPOS_IDENTIFICACIONES = 'taller.tipos-identificaciones';
export const CLAVE_PROVEEDORES = 'taller.proveedores';
export const CLAVE_PRODUCTOS_PROVEEDOR = 'taller.proveedores.productos';
export const CLAVE_CONTACTOS_PROVEEDOR = 'taller.proveedores.contactos';

/**
 * Lo que se guarda de un usuario. `nombre` queda afuera a propósito: igual que en la
 * base, vive en `Empleados.Nombre` y se resuelve al leer (ver `usuariosLocal`).
 *
 * Los roles se guardan como identificadores, que es el equivalente de `RolesXUsuarios`:
 * el nombre se resuelve al leer, igual que hace la API con el procedimiento.
 */
export type UsuarioAlmacenado = Omit<Usuario, 'nombre' | 'roles'> & {
    rolesIds: number[];
    /**
     * `true` mientras la contraseña guardada sea la temporal de un restablecimiento
     * (#29, criterio 3). Contra la API esto se deriva de `Bitacoras`, que el mock no
     * tiene; acá es una marca en el propio usuario para poder probar el flujo completo
     * sin `NEXT_PUBLIC_API_URL`.
     */
    debeCambiarContrasenia?: boolean;
};

/** Mismo catálogo que siembra la API en la tabla `Permisos` (RF-014). */
const PERMISOS_SEMILLA: Permiso[] = CATALOGO_PERMISOS.map((permiso, indice) => ({
    id: indice + 1,
    nombre: permiso.nombre,
    descripcion: permiso.descripcion,
    modulo: permiso.modulo,
    activo: true
}));

/**
 * Los mismos roles que siembra la API (criterio 5 de la #35): el orden del arreglo fija
 * los ids, así que `Administrador` sigue siendo el 1 y `Operador` —que era el 2— se
 * corre al final. El único id del que algo depende es el 1, que es el rol del `admin`
 * de `USUARIOS_SEMILLA`.
 */
const ROLES_SEMILLA: Rol[] = ROLES_DE_SEMILLA.map((rol, indice) => ({
    id: indice + 1,
    nombre: rol.nombre,
    descripcion: rol.descripcion,
    permisos: ordenarClaves(rol.permisos),
    activo: true,
    // Lo real lo cuenta `rolesLocal` sobre los usuarios guardados; en la semilla es 0.
    usuariosAsignados: 0
}));

/*
 * `puestoEmpleadoId` es una FK en el esquema real (`PuestosEmpleados`, alineación con el esquema
 * oficial del hosting, fase 2); acá son sólo ids de la semilla del mock, no tienen que coincidir con
 * los del catálogo real. `puesto` sí importa: `esMecanico()` compara por ese nombre exacto.
 */
const EMPLEADOS_SEMILLA: Empleado[] = [
    {
        id: 1,
        identificacion: '000000000',
        nombre: 'Administrador',
        correo: 'admin@taller.local',
        telefono: null,
        puesto: 'Asistente administrativo',
        puestoEmpleadoId: 10,
        fechaContratacion: '2024-01-01',
        activo: true
    },
    {
        id: 2,
        identificacion: '111111111',
        nombre: 'Mecánico de prueba',
        correo: 'mecanico@taller.local',
        telefono: null,
        puesto: 'Mecánico general',
        puestoEmpleadoId: 4,
        fechaContratacion: '2024-06-15',
        activo: true
    }
];

const USUARIOS_SEMILLA: UsuarioAlmacenado[] = [
    {
        id: 1,
        usuario: 'admin',
        correo: 'admin@taller.local',
        contrasenia: 'admin123',
        empleadoId: 1,
        rolesIds: [1],
        activo: true
    }
];

/**
 * Semilla de clientes del mock (#40).
 *
 * Sin esto la pantalla se desarrolla contra una lista vacía y los criterios 3 y 4 no se
 * pueden ver sin base (trampa 4 del contexto). Los datos están elegidos para probar el
 * buscador de la #42: un nombre con acento —`'jose'` tiene que encontrar `'José'`— y una
 * razón social, más un inactivo para ver que desactivar no es borrar (#41).
 */
const CLIENTES_SEMILLA: Cliente[] = [
    {
        id: 1,
        tipoIdentificacionId: 1,
        identificacion: '111222333',
        nombre: 'José Pérez',
        telefono: '88881111',
        correo: 'jose.perez@correo.com',
        direccion: 'San José, Costa Rica',
        activo: true,
        fechaRegistro: null
    },
    {
        id: 2,
        tipoIdentificacionId: 2,
        identificacion: '3101999888',
        nombre: 'Taller Hermanos S.A.',
        telefono: '22223333',
        correo: 'info@hermanos.cr',
        direccion: 'Heredia, Costa Rica',
        activo: true,
        fechaRegistro: null
    },
    {
        id: 3,
        tipoIdentificacionId: 1,
        identificacion: '204450678',
        nombre: 'María Rodríguez',
        telefono: null,
        correo: null,
        direccion: null,
        activo: false,
        fechaRegistro: null
    }
];

/** `localStorage` no existe durante el render del servidor. */
const hayNavegador = () => typeof window !== 'undefined';

function leer<T>(clave: string, semilla: T[]): T[] {
    if (!hayNavegador()) {
        return [];
    }

    const crudo = window.localStorage.getItem(clave);

    if (crudo === null) {
        escribir(clave, semilla);
        return semilla;
    }

    try {
        const datos = JSON.parse(crudo);
        return Array.isArray(datos) ? datos : [];
    } catch {
        // Dato corrupto (edición manual del storage): se reinicia con la semilla
        // en lugar de dejar la pantalla rota.
        escribir(clave, semilla);
        return semilla;
    }
}

function escribir<T>(clave: string, datos: T[]): void {
    if (!hayNavegador()) {
        return;
    }

    window.localStorage.setItem(clave, JSON.stringify(datos));
}

/**
 * Usuario tal como pudo quedar guardado por una versión anterior del front, cuando
 * tenía un solo rol en la columna `rolId`.
 */
type UsuarioGuardado = UsuarioAlmacenado & { rolId?: number };

/**
 * Criterio 5 de la #24: cada usuario conserva su rol actual como único registro de la
 * nueva relación. Nadie pierde accesos — el `rolId` viejo se convierte en `[rolId]`.
 */
function migrarUsuario(usuario: UsuarioGuardado): UsuarioAlmacenado {
    const { rolId, ...limpio } = usuario;

    if (Array.isArray(usuario.rolesIds)) {
        return limpio;
    }

    return { ...limpio, rolesIds: rolId ? [rolId] : [] };
}

export const leerUsuarios = (): UsuarioAlmacenado[] => {
    const guardados = leer<UsuarioGuardado>(CLAVE_USUARIOS, USUARIOS_SEMILLA);
    const migrados = guardados.map(migrarUsuario);

    // Se persiste una sola vez: la próxima lectura ya encuentra el modelo nuevo.
    if (guardados.some((usuario) => !Array.isArray(usuario.rolesIds))) {
        escribir(CLAVE_USUARIOS, migrados);
    }

    return migrados;
};

export const escribirUsuarios = (usuarios: UsuarioAlmacenado[]) => escribir(CLAVE_USUARIOS, usuarios);

/** Sólo lectura: el alta de empleados no es parte de este módulo. */
export const leerEmpleados = () => leer<Empleado>(CLAVE_EMPLEADOS, EMPLEADOS_SEMILLA);

export const leerPermisos = () => leer<Permiso>(CLAVE_PERMISOS, PERMISOS_SEMILLA);

export const leerClientes = () => leer<Cliente>(CLAVE_CLIENTES, CLIENTES_SEMILLA);
export const escribirClientes = (clientes: Cliente[]) => escribir(CLAVE_CLIENTES, clientes);
export const leerTiposIdentificaciones = () => leer<TipoIdentificacion>(CLAVE_TIPOS_IDENTIFICACIONES, TIPOS_IDENTIFICACIONES_SEMILLA);
export const escribirTiposIdentificaciones = (tipos: TipoIdentificacion[]) => escribir(CLAVE_TIPOS_IDENTIFICACIONES, tipos);

/**
 * Vehículos (#44). La semilla usa los ids de `CATALOGOS_DE_VEHICULOS`, que replica la que
 * `sp_Vehiculos_SembrarCatalogos` mete en la base: sin catálogos, el diálogo del criterio 1
 * se desarrolla contra cinco desplegables vacíos.
 *
 * Uno de los dos **sin VIN**, para poder ver que dos vehículos sin VIN no son un duplicado.
 */
const VEHICULOS_SEMILLA: Vehiculo[] = [
    {
        id: 1,
        clienteId: 1,
        clienteNombre: 'José Pérez',
        placa: 'BCD-123',
        vin: '1HGCM82633A004352',
        marcaId: 1,
        marca: 'Toyota',
        modeloId: 1,
        modelo: 'Corolla',
        anio: 2019,
        tipoVehiculoId: 1,
        tipoVehiculo: 'Sedán',
        tipoCombustibleId: 1,
        tipoCombustible: 'Gasolina',
        categoriaVehiculoId: 1,
        categoriaVehiculo: 'Liviano',
        color: 'Gris',
        cilindraje: '1.8L',
        kilometrajeActual: 84500,
        observaciones: null,
        activo: true,
        fechaIngresoRegistro: null
    },
    {
        id: 2,
        clienteId: 2,
        clienteNombre: 'Taller Hermanos S.A.',
        placa: 'CL-987654',
        // Sin VIN a propósito: dos así no son un duplicado.
        vin: null,
        marcaId: 5,
        marca: 'Mitsubishi',
        modeloId: 15,
        modelo: 'L200',
        anio: null,
        tipoVehiculoId: 4,
        tipoVehiculo: 'Pick-up',
        tipoCombustibleId: 2,
        tipoCombustible: 'Diésel',
        categoriaVehiculoId: 3,
        categoriaVehiculo: 'Carga',
        color: null,
        cilindraje: null,
        kilometrajeActual: null,
        observaciones: 'Flotilla de la empresa.',
        activo: true,
        fechaIngresoRegistro: null
    }
];

export const leerVehiculos = () => leer<Vehiculo>(CLAVE_VEHICULOS, VEHICULOS_SEMILLA);
export const escribirVehiculos = (vehiculos: Vehiculo[]) => escribir(CLAVE_VEHICULOS, vehiculos);
export const escribirPermisos = (permisos: Permiso[]) => escribir(CLAVE_PERMISOS, permisos);

/**
 * Rol tal como pudo quedar guardado por una versión anterior del front: los permisos
 * vivían en un solo campo separado por coma y con la nomenclatura vieja.
 */
type RolAlmacenado = Rol & { pantallas?: string };

/**
 * Equivalencias de la nomenclatura vieja (criterio 3 de la #23). El mismo mapeo que
 * hace `sp_PermisosXRoles_MigrarClavesLegado` en la base.
 */
const ACCIONES_LEGADO: Record<string, string> = { ver: 'consultar', editar: 'modificar' };

const migrarClave = (clave: string): string => {
    const [modulo, accion] = clave.split('/');

    return accion && ACCIONES_LEGADO[accion] ? `${modulo}/${ACCIONES_LEGADO[accion]}` : clave;
};

/**
 * Convierte un rol guardado por una versión anterior al modelo de lista de permisos.
 * Ningún rol pierde accesos: cada clave del CSV se conserva, traducida si hacía falta.
 */
function migrarRol(rol: RolAlmacenado): Rol {
    if (Array.isArray(rol.permisos)) {
        const { pantallas: _pantallas, ...limpio } = rol;

        return limpio;
    }

    const claves = (rol.pantallas ?? '')
        .split(',')
        .map((clave) => clave.trim())
        .filter(Boolean)
        .map(migrarClave);

    const { pantallas: _pantallas, ...limpio } = rol;

    return { ...limpio, permisos: ordenarClaves(claves) };
}

export const leerRoles = (): Rol[] => {
    const guardados = leer<RolAlmacenado>(CLAVE_ROLES, ROLES_SEMILLA);
    const migrados = guardados.map(migrarRol);

    // Se persiste una sola vez: la próxima lectura ya encuentra el modelo nuevo.
    if (guardados.some((rol) => !Array.isArray(rol.permisos))) {
        escribir(CLAVE_ROLES, migrados);
    }

    return migrados;
};

export const escribirRoles = (roles: Rol[]) => escribir(CLAVE_ROLES, roles);

/**
 * Proveedores (#94). **Sin semilla**: la tabla real arranca vacía y el mock no puede ser más
 * generoso que la base — inventar proveedores acá haría que el modo mock mostrara compras posibles
 * que contra la API no existen.
 */
export const leerProveedores = () => leer<Proveedor>(CLAVE_PROVEEDORES, []);
export const escribirProveedores = (proveedores: Proveedor[]) => escribir(CLAVE_PROVEEDORES, proveedores);

/* #95. Sin semilla, por la misma razón que los proveedores: las tablas reales arrancan vacías. */
export const leerProductosDeProveedor = () => leer<ProductoDelProveedor>(CLAVE_PRODUCTOS_PROVEEDOR, []);
export const escribirProductosDeProveedor = (filas: ProductoDelProveedor[]) => escribir(CLAVE_PRODUCTOS_PROVEEDOR, filas);
export const leerContactosDeProveedor = () => leer<ContactoDelProveedor>(CLAVE_CONTACTOS_PROVEEDOR, []);
export const escribirContactosDeProveedor = (filas: ContactoDelProveedor[]) => escribir(CLAVE_CONTACTOS_PROVEEDOR, filas);

/** Siguiente id autoincremental, como haría la base. */
export function siguienteId(registros: { id: number }[]): number {
    return registros.reduce((maximo, registro) => Math.max(maximo, registro.id), 0) + 1;
}

/** Simula la latencia de una llamada HTTP para que la UI se comporte igual que con la API. */
export function demora<T>(valor: T): Promise<T> {
    return new Promise((resolver) => setTimeout(() => resolver(valor), 120));
}

/** Borra los datos y vuelve a la semilla. Útil durante el desarrollo. */
export function reiniciarDatos(): void {
    escribir(CLAVE_PERMISOS, PERMISOS_SEMILLA);
    escribir(CLAVE_ROLES, ROLES_SEMILLA);
    escribir(CLAVE_EMPLEADOS, EMPLEADOS_SEMILLA);
    escribir(CLAVE_USUARIOS, USUARIOS_SEMILLA);
    escribir(CLAVE_CLIENTES, CLIENTES_SEMILLA);
    escribir(CLAVE_VEHICULOS, VEHICULOS_SEMILLA);
    escribir(CLAVE_TIPOS_IDENTIFICACIONES, TIPOS_IDENTIFICACIONES_SEMILLA);
}

/**
 * Los permisos vigentes de la sesión del mock, **de forma sincrónica**.
 *
 * `services/sesion.ts` ya los resuelve, pero lo hace `async` y devolviendo el usuario completo;
 * esto es lo mínimo que un servicio del mock necesita para imponer una regla que depende de un
 * permiso —el descuento del criterio 3 del #60— sin volverse dependiente de la capa de sesión.
 *
 * Un rol desactivado no aporta permisos, igual que en `sp_Permisos_ListarPorUsuario`. Sin sesión
 * devuelve la lista vacía, que es lo correcto: nadie autoriza nada.
 */
export function permisosDeLaSesion(): string[] {
    const sesion = sesionGuardada();

    if (!sesion) {
        return [];
    }

    const usuario = leerUsuarios().find((item) => item.id === sesion.usuarioId);

    if (!usuario || !usuario.activo) {
        return [];
    }

    const roles = leerRoles().filter((rol) => rol.activo && (usuario.rolesIds ?? []).includes(rol.id));

    return ordenarClaves(roles.flatMap((rol) => rol.permisos));
}
