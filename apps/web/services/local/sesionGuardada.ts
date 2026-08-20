/**
 * La sesión del modo mock: un `{ usuarioId }` en `localStorage`.
 *
 * Vive en su propio módulo —y no dentro de `services/sesion.ts`, que es de donde salió—
 * para romper un ciclo de imports: `sesion.ts` necesita al mock de usuarios
 * (`debeCambiarContraseniaLocal`, `registrarAccesoLocal`) y desde la #33 el mock de
 * usuarios necesita saber quién está logueado para imponer la regla del criterio 4. Esto
 * no depende de nada, así que las dos puntas lo pueden importar.
 *
 * Sólo aplica sin `NEXT_PUBLIC_API_URL`: contra la API la sesión vive en el servidor y
 * viaja en una cookie `httpOnly` que el front no puede leer (#25).
 */

export const CLAVE_SESION = 'taller.sesion';

export interface Sesion {
    usuarioId: number;
}

const hayNavegador = () => typeof window !== 'undefined';

export function sesionGuardada(): Sesion | null {
    if (!hayNavegador()) {
        return null;
    }

    const crudo = window.localStorage.getItem(CLAVE_SESION);

    if (!crudo) {
        return null;
    }

    try {
        const sesion = JSON.parse(crudo);
        return typeof sesion?.usuarioId === 'number' ? sesion : null;
    } catch {
        return null;
    }
}

export function guardarSesion(usuarioId: number): void {
    if (hayNavegador()) {
        window.localStorage.setItem(CLAVE_SESION, JSON.stringify({ usuarioId }));
    }
}

/** Sólo limpia el rastro local; contra la API la sesión la cierra el servidor. */
export function olvidarSesionLocal(): void {
    if (hayNavegador()) {
        window.localStorage.removeItem(CLAVE_SESION);
    }
}
