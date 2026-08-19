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
