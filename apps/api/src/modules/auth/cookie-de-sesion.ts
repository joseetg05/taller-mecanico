import { CookieOptions, Request, Response } from 'express';

/**
 * La cookie de sesión: `httpOnly` (ningún script la lee, así un XSS no se lleva la
 * credencial), `sameSite: 'lax'` y `secure` sólo cuando se sirve por HTTPS (#142).
 *
 * No se usa `cookie-parser`: leer una cookie por nombre es una línea y evita sumar una
 * dependencia al proyecto.
 */
export const COOKIE_DE_SESION = 'taller.sesion';

const opciones = (segura: boolean): CookieOptions => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: segura,
    path: '/'
});

/** Lee la cookie de sesión de la petición sin depender de `cookie-parser`. */
export function leerCookieDeSesion(peticion: Request): string | undefined {
    const crudo = peticion.headers.cookie;

    if (!crudo) {
        return undefined;
    }

    for (const parte of crudo.split(';')) {
        const separador = parte.indexOf('=');

        if (separador < 0) {
            continue;
        }

        if (parte.slice(0, separador).trim() === COOKIE_DE_SESION) {
            return decodeURIComponent(parte.slice(separador + 1).trim());
        }
    }

    return undefined;
}

export function escribirCookieDeSesion(respuesta: Response, identificador: string, segura: boolean): void {
    respuesta.cookie(COOKIE_DE_SESION, identificador, opciones(segura));
}

export function borrarCookieDeSesion(respuesta: Response, segura: boolean): void {
    respuesta.clearCookie(COOKIE_DE_SESION, opciones(segura));
}
