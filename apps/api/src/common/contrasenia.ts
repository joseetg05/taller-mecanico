import { randomBytes } from 'crypto';

/**
 * Reglas de contraseña compartidas por el alta de usuarios y el cambio propio (#28).
 *
 * El mínimo era 6 hasta la #28: el criterio 3 de ese tiquete pide 8 para el cambio
 * propio, y tener dos mínimos distintos según la pantalla dejaría que un administrador
 * creara una contraseña que su dueño no puede volver a poner. Viven acá, en un solo
 * lugar, para que los dos DTO no puedan separarse.
 */
export const LARGO_MINIMO_CONTRASENIA = 8;

export const MENSAJE_LARGO_MINIMO_CONTRASENIA = `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENIA} caracteres.`;

/**
 * Alfabeto de las contraseñas temporales (#29). Sin `0/O`, `1/l/I` ni `5/S`: la
 * temporal se dicta o se copia a mano de una pantalla, y confundir un carácter deja al
 * usuario afuera sin saber por qué.
 */
const ALFABETO_TEMPORAL = 'ABCDEFGHJKMNPQRTUVWXYZabcdefghijkmnpqrstuvwxyz2346789';

/** Un par más que el mínimo del proyecto: sobra margen y sigue siendo dictable. */
const LARGO_TEMPORAL = 10;

/**
 * Contraseña temporal para el restablecimiento administrativo (#29, criterio 2).
 *
 * `randomBytes` y no `Math.random()`: es una credencial, aunque dure un solo ingreso.
 * El rechazo por módulo evita el sesgo hacia los primeros caracteres del alfabeto.
 *
 * El valor existe UNA sola vez: se devuelve al administrador y no se guarda en claro
 * en ningún lado — ni en la base, ni en la bitácora, ni en el log.
 */
export function generarContraseniaTemporal(largo: number = LARGO_TEMPORAL): string {
    const maximoSinSesgo = Math.floor(256 / ALFABETO_TEMPORAL.length) * ALFABETO_TEMPORAL.length;
    let temporal = '';

    while (temporal.length < largo) {
        for (const byte of randomBytes(largo)) {
            if (byte < maximoSinSesgo) {
                temporal += ALFABETO_TEMPORAL[byte % ALFABETO_TEMPORAL.length];

                if (temporal.length === largo) {
                    break;
                }
            }
        }
    }

    return temporal;
}
