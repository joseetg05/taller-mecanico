import { ErrorDeNegocio } from '../contratos';

/**
 * Cliente HTTP contra la API NestJS. Todavía no se usa: `services/index.ts` sólo lo
 * activa cuando `NEXT_PUBLIC_API_URL` está definida. Ver `.env.example`.
 */

export const URL_API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';

export async function pedir<T>(ruta: string, opciones: RequestInit = {}): Promise<T> {
    const respuesta = await fetch(`${URL_API}${ruta}`, {
        ...opciones,
        headers: { 'Content-Type': 'application/json', ...opciones.headers }
    });

    if (!respuesta.ok) {
        // La API devuelve { message } al estilo NestJS; si no, se usa el status.
        const detalle = await respuesta.json().catch(() => null);
        const mensaje = detalle?.message ?? `Error ${respuesta.status} al llamar a ${ruta}`;

        throw new ErrorDeNegocio(Array.isArray(mensaje) ? mensaje.join(' ') : mensaje);
    }

    if (respuesta.status === 204) {
        return undefined as T;
    }

    return respuesta.json() as Promise<T>;
}
