/**
 * Literales del alta, la edición y el cambio de estado de usuarios (#32 y #33).
 *
 * Están acá y no sueltos en el `catch` de `UsuariosService` porque los mismos textos los
 * redacta `sql/procedimientos/usuarios.sql` y los replica el mock del front
 * (`apps/web/data/usuarios.ts`): tres copias que tienen que decir lo mismo palabra por
 * palabra, porque el criterio pide el literal.
 */

/** Criterio 3 de la #32. Un solo mensaje para el nombre y para el correo repetidos. */
export const MENSAJE_USUARIO_O_CORREO_REPETIDO = 'El usuario o correo ya está registrado.';

/**
 * Criterio 2 de la #32. Lo lanza `sp_Usuarios_Insertar` con el código 50204.
 *
 * Desde la #40 el texto vive en `common/mensajes.ts`: lo piden también roles, permisos y
 * clientes, y cuatro copias del mismo literal es lo que estos tiquetes vienen
 * corrigiendo. Se sigue exportando desde acá para que el módulo se lea completo.
 */
export { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../common/mensajes';

/**
 * Criterio 4 de la #33. Las dos operaciones que dejarían a quien las pide afuera del
 * sistema —desactivarse y borrarse— comparten el mensaje, porque el criterio pide un
 * literal y no dos.
 *
 * La regla la impone la API y no sólo la pantalla: la grilla esconde los botones sobre
 * la propia fila, pero un `PATCH /api/usuarios/<mi-id>/estado` a mano se saltea eso, y
 * el efecto es inmediato —`sp_Permisos_ListarPorUsuario` filtra por `Usuarios.Estado`,
 * así que la petición siguiente responde 401—. Si además era el único administrador
 * activo, no queda nadie que pueda volver a repartir accesos.
 */
export const MENSAJE_NO_SOBRE_UNO_MISMO = 'No puede desactivar ni eliminar su propio usuario.';

/**
 * La otra regla de "no sobre uno mismo", la de la #29. Vive al lado de la anterior a
 * propósito: son una familia, y se leen mejor juntas que repartidas. Dicen cosas
 * distintas porque hacen cosas distintas —ésta manda a la alternativa que sí existe
 * (#28), la otra prohíbe— y conviene que la diferencia se vea de un vistazo.
 */
export const MENSAJE_CONTRASENIA_PROPIA = 'Para cambiar tu propia contraseña usá "Cambiar contraseña".';
