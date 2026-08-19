import { Request } from 'express';

/**
 * IP de origen de la petición, lista para `Bitacoras.DireccionIP`.
 *
 * La columna es `VARCHAR(45)` — el largo de una IPv6 completa — así que se recorta por
 * las dudas, y una cadena vacía se guarda como NULL en vez de como ''.
 *
 * Vive acá y no en cada consumidor porque la usan el guard (accesos denegados), el
 * login y el logout: tres copias del mismo `slice(0, 45)` es una de más.
 */
export function direccionIpDe(peticion: Request): string | null {
    return (peticion.ip ?? peticion.socket?.remoteAddress ?? '').slice(0, 45) || null;
}
