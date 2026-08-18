import { Empleado, Permiso, Rol, Usuario } from '@/types';
import { CATALOGO_PERMISOS } from '../../data/catalogo-permisos';
import { TODAS_LAS_CLAVES, nivelesACsv, pantallasACsv } from '../../data/pantallas';

/**
 * Acceso a `localStorage` con la semilla inicial. Es el back-end temporal hasta que
 * exista la API: sólo lo usan los servicios de `services/local/`.
 */

export const CLAVE_USUARIOS = 'taller.usuarios';
export const CLAVE_ROLES = 'taller.roles';
export const CLAVE_EMPLEADOS = 'taller.empleados';
export const CLAVE_PERMISOS = 'taller.permisos';

/**
 * Lo que se guarda de un usuario. `nombre` queda afuera a propósito: igual que en la
 * base, vive en `Empleados.Nombre` y se resuelve al leer (ver `usuariosLocal`).
 */
export type UsuarioAlmacenado = Omit<Usuario, 'nombre'>;

/** Mismo catálogo que siembra la API en la tabla `Permisos` (RF-014). */
const PERMISOS_SEMILLA: Permiso[] = CATALOGO_PERMISOS.map((permiso, indice) => ({
    id: indice + 1,
    nombre: permiso.nombre,
    descripcion: permiso.descripcion,
    modulo: permiso.modulo,
    activo: true
}));

const ROLES_SEMILLA: Rol[] = [
    {
        id: 1,
        nombre: 'Administrador',
        descripcion: 'Acceso total al sistema',
        pantallas: pantallasACsv(TODAS_LAS_CLAVES),
        activo: true
    },
    {
        id: 2,
        nombre: 'Operador',
        descripcion: 'Consulta de usuarios, sin edición',
        pantallas: nivelesACsv({ inicio: 'lectura', usuarios: 'lectura' }),
        activo: true
    }
];

const EMPLEADOS_SEMILLA: Empleado[] = [
    {
        id: 1,
        identificacion: '000000000',
        nombre: 'Administrador',
        correo: 'admin@taller.local',
        telefono: null,
        puesto: 'Administración',
        activo: true
    },
    {
        id: 2,
        identificacion: '111111111',
        nombre: 'Mecánico de prueba',
        correo: 'mecanico@taller.local',
        telefono: null,
        puesto: 'Mecánico',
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
        rolId: 1,
        activo: true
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

export const leerUsuarios = () => leer<UsuarioAlmacenado>(CLAVE_USUARIOS, USUARIOS_SEMILLA);
export const escribirUsuarios = (usuarios: UsuarioAlmacenado[]) => escribir(CLAVE_USUARIOS, usuarios);

/** Sólo lectura: el alta de empleados no es parte de este módulo. */
export const leerEmpleados = () => leer<Empleado>(CLAVE_EMPLEADOS, EMPLEADOS_SEMILLA);

export const leerPermisos = () => leer<Permiso>(CLAVE_PERMISOS, PERMISOS_SEMILLA);
export const escribirPermisos = (permisos: Permiso[]) => escribir(CLAVE_PERMISOS, permisos);

export const leerRoles = () => leer<Rol>(CLAVE_ROLES, ROLES_SEMILLA);
export const escribirRoles = (roles: Rol[]) => escribir(CLAVE_ROLES, roles);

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
}
