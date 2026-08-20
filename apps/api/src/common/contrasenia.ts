import { randomBytes } from 'crypto';
import { getRounds } from 'bcryptjs';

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

/* ============================================================
   Esquema de hash vigente (#38)

   Las tres constantes que definen CÓMO se hashea viven acá y no en
   `usuarios.service.ts` porque desde este tiquete tienen dos
   lectores: el que escribe la contraseña (`UsuariosService.hashear`)
   y el que decide si un hash guardado quedó viejo
   (`esquemaDesactualizado`, que usa el login para recalcularlo).
   Si estuvieran duplicadas, un cambio de coste dejaría al detector
   comparando contra el valor anterior y el rehash no se dispararía
   nunca.
   ------------------------------------------------------------ */

/**
 * Coste de bcrypt. Subirlo encarece cada login de forma deliberada; si se sube, el
 * rehash del criterio 5 de la #38 migra las contraseñas existentes solo, a medida que
 * cada usuario vuelve a entrar.
 */
export const VUELTAS_DE_SAL = 10;

/** Variante de bcrypt que emite la versión de `bcryptjs` que usa el proyecto. */
export const VARIANTE_BCRYPT = '$2b$';

/**
 * Largo del prefijo `$2b$10$<22 caracteres de sal>` que bcrypt antepone al hash.
 *
 * Ese prefijo **es** la sal con la que se hasheó, y es lo que se guarda en
 * `Usuarios.Sal` (ver `UsuariosService.hashear`).
 */
export const LARGO_SAL_BCRYPT = 29;

/**
 * Si un hash guardado NO corresponde al esquema vigente y hay que recalcularlo en el
 * próximo ingreso exitoso (criterio 5 de la #38).
 *
 * No hace falta una columna de versión: el propio hash dice con qué se generó. El
 * prefijo identifica la variante —y delataría un cambio de algoritmo, porque un hash
 * de scrypt o argon2 no empieza con `$2b$`— y `getRounds` devuelve el coste. Se
 * compara eso contra las constantes de arriba.
 *
 * `getRounds` lanza si el valor no es un hash bcrypt válido. Eso también es un
 * esquema desactualizado —es justo el caso "el algoritmo cambió"—, así que se traduce
 * a `true` en vez de propagarse: quien llama está dentro de un login que ya fue
 * exitoso y no puede recibir una excepción por esto.
 */
export function esquemaDesactualizado(hash: string): boolean {
    if (!hash.startsWith(VARIANTE_BCRYPT)) {
        return true;
    }

    try {
        return getRounds(hash) !== VUELTAS_DE_SAL;
    } catch {
        return true;
    }
}
