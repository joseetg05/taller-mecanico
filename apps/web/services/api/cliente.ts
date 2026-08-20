import { ErrorDeNegocio } from '../contratos';

/**
 * Cliente HTTP contra la API NestJS. `services/index.ts` sólo lo activa cuando
 * `NEXT_PUBLIC_API_URL` está definida. Ver `.env.example`.
 *
 * La sesión viaja en una cookie `httpOnly` que emite la API (issue #25), así que TODA
 * petición va con `credentials: 'include'`; el front no guarda ni envía credenciales.
 */

export const URL_API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';

/** Ruta a la que se manda al usuario cuando el servidor da por muerta la sesión. */
const RUTA_LOGIN = '/auth/login';

/**
 * Error de una respuesta HTTP con su código, para los pocos casos donde el código
 * cambia la decisión: el logout necesita distinguir un 401 —"ya no había sesión",
 * que es el caso feliz— de un fallo real de red o un 5xx (criterio 5 de la #27).
 *
 * Sigue siendo un `ErrorDeNegocio`, así que las pantallas que sólo muestran
 * `excepcion.message` no se enteran del cambio.
 */
export class ErrorHttp extends ErrorDeNegocio {
    constructor(
        mensaje: string,
        readonly estado: number
    ) {
        super(mensaje);
        this.name = 'ErrorHttp';
    }
}

export interface OpcionesDePeticion {
    /**
     * `false` para las llamadas que preguntan por la sesión: un 401 ahí es la respuesta
     * esperada ("no hay sesión"), no una sesión que se cayó, y redirigir sería un bucle.
     */
    redirigirEn401?: boolean;
}

/**
 * Un 401 se maneja en UN solo lugar y no repartido por las pantallas (criterio 5):
 * si el usuario o su rol fueron desactivados con la sesión abierta, la próxima
 * petición lo saca al login.
 */
function alPerderLaSesion(): void {
    if (typeof window === 'undefined' || window.location.pathname === RUTA_LOGIN) {
        return;
    }

    window.location.replace(RUTA_LOGIN);
}

export async function pedir<T>(ruta: string, opciones: RequestInit = {}, { redirigirEn401 = true }: OpcionesDePeticion = {}): Promise<T> {
    const respuesta = await fetch(`${URL_API}${ruta}`, {
        ...opciones,
        // Sin esto el navegador no manda la cookie de sesión y todo responde 401.
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...opciones.headers }
    });

    if (!respuesta.ok) {
        // La API devuelve { message } al estilo NestJS; si no, se usa el status.
        const detalle = await respuesta.json().catch(() => null);
        const mensaje = detalle?.message ?? `Error ${respuesta.status} al llamar a ${ruta}`;

        if (respuesta.status === 401 && redirigirEn401) {
            alPerderLaSesion();
        }

        /*
         * El `ValidationPipe` devuelve **un mensaje por campo inválido**, y varios criterios
         * usan el mismo literal en todos sus obligatorios: un alta de vehículo sin nada
         * (#44) trae 'Debe completar los campos obligatorios.' seis veces. Se deduplica
         * antes de unir, o el toast repite el mismo texto media docena de veces.
         */
        const texto = Array.isArray(mensaje) ? Array.from(new Set(mensaje)).join(' ') : mensaje;

        throw new ErrorHttp(texto, respuesta.status);
    }

    if (respuesta.status === 204) {
        return undefined as T;
    }

    return respuesta.json() as Promise<T>;
}
