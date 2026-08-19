/**
 * Reglas de contraseña del front, iguales a las de la API
 * (`apps/api/src/common/contrasenia.ts`).
 *
 * El mínimo era 6 hasta la #28: el criterio 3 pide 8 para el cambio propio, y tener
 * dos mínimos distintos según la pantalla dejaría que un administrador creara una
 * contraseña que su dueño no puede volver a poner. La semilla `admin123` tiene
 * exactamente 8, así que no se rompe.
 */
export const LARGO_MINIMO_CONTRASENIA = 8;

export const MENSAJE_LARGO_MINIMO_CONTRASENIA = `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENIA} caracteres.`;

/** Criterio 3 de la #28. */
export const MENSAJE_CONTRASENIAS_DISTINTAS = 'Las contraseñas no coinciden.';

/** Criterio 2 de la #28. Lo devuelve la API y lo replica el mock. */
export const MENSAJE_ACTUAL_INCORRECTA = 'La contraseña actual es incorrecta.';

/** Criterio 5 de la #28: cualquier fallo que no sea uno de los de arriba. */
export const MENSAJE_CAMBIO_FALLIDO = 'No se pudo cambiar la contraseña, intente nuevamente.';

/** Criterio 4 de la #28. */
export const MENSAJE_CAMBIO_EXITOSO = 'Contraseña actualizada correctamente.';

/**
 * Texto literal del criterio 2 de la #29. La temporal se muestra UNA sola vez.
 */
export const mensajeContraseniaTemporal = (valor: string) => `Contraseña temporal generada: ${valor}. Anótela, no volverá a mostrarse.`;

/** Texto literal del criterio 1 de la #29. */
export const CONFIRMAR_RESTABLECIMIENTO = '¿Desea restablecer la contraseña de este usuario?';

/** Criterio 3 de la #29: lo que responde la API mientras la contraseña sea temporal. */
export const MENSAJE_CONTRASENIA_TEMPORAL = 'Debe definir una contraseña nueva antes de continuar.';

/** Mismo alfabeto sin caracteres ambiguos que usa la API. Sólo lo necesita el mock. */
const ALFABETO_TEMPORAL = 'ABCDEFGHJKMNPQRTUVWXYZabcdefghijkmnpqrstuvwxyz2346789';

/**
 * Contraseña temporal del **modo mock** (#29). En modo API la genera el servidor con
 * `crypto.randomBytes`; acá alcanza con `crypto.getRandomValues` del navegador, que es
 * el equivalente disponible.
 */
export function generarContraseniaTemporal(largo = 10): string {
    const bytes = new Uint8Array(largo);
    window.crypto.getRandomValues(bytes);

    return Array.from(bytes, (byte) => ALFABETO_TEMPORAL[byte % ALFABETO_TEMPORAL.length]).join('');
}
