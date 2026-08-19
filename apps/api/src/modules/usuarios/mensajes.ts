/**
 * Literales del alta y la edición de usuarios (#32, criterios 2 y 3).
 *
 * Están acá y no sueltos en el `catch` de `UsuariosService` porque los mismos textos los
 * redacta `sql/procedimientos/usuarios.sql` y los replica el mock del front
 * (`apps/web/data/usuarios.ts`): tres copias que tienen que decir lo mismo palabra por
 * palabra, porque el criterio pide el literal.
 */

/** Criterio 3 de la #32. Un solo mensaje para el nombre y para el correo repetidos. */
export const MENSAJE_USUARIO_O_CORREO_REPETIDO = 'El usuario o correo ya está registrado.';

/** Criterio 2 de la #32. Lo lanza `sp_Usuarios_Insertar` con el código 50204. */
export const MENSAJE_CAMPOS_OBLIGATORIOS = 'Debe completar los campos obligatorios.';
