import { Rol, Usuario } from '@/types';
import { TODAS_LAS_CLAVES, nivelesACsv, pantallasACsv } from '../../data/pantallas';

/**
 * Acceso a `localStorage` con la semilla inicial. Es el back-end temporal hasta que
 * exista la API: sólo lo usan los servicios de `services/local/`.
 */

export const CLAVE_USUARIOS = 'taller.usuarios';
export const CLAVE_ROLES = 'taller.roles';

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

const USUARIOS_SEMILLA: Usuario[] = [
    {
        id: 1,
        usuario: 'admin',
        nombre: 'Administrador',
        correo: 'admin@taller.local',
        contrasenia: 'admin123',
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

export const leerUsuarios = () => leer<Usuario>(CLAVE_USUARIOS, USUARIOS_SEMILLA);
export const escribirUsuarios = (usuarios: Usuario[]) => escribir(CLAVE_USUARIOS, usuarios);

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
    escribir(CLAVE_ROLES, ROLES_SEMILLA);
    escribir(CLAVE_USUARIOS, USUARIOS_SEMILLA);
}
