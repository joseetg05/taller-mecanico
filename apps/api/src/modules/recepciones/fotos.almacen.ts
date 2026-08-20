import { BadRequestException, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Guardado de las fotografías de recepción en **disco del servidor** (#54, §2.a).
 *
 * `RecepcionesFotos.RutaArchivo` es texto: la base guarda **dónde está** la imagen, no la imagen.
 * Y el esquema no dice dónde es eso, así que había tres caminos —disco, servicio externo, o
 * `VARBINARY` en la base— y el tercero no se puede sin cambiar el DDL, que no es nuestro.
 *
 * **La limitación, dicha:** los archivos no están en git ni en la base. Si el proyecto se entrega
 * como repositorio + script SQL, **las fotos no viajan**, y en un hosting efímero se pierden en
 * cada despliegue. Está escrito en `docs/CONTEXTO-DESARROLLO.md` y en el PR del #54.
 */

/** El tope del criterio 2, en bytes. 5 MB exactos, no 5 000 000. */
export const TAMANIO_MAXIMO = 5 * 1024 * 1024;

/** Criterio 2, **literal exacto**. El mismo texto en el navegador y en la API. */
export const MENSAJE_ARCHIVO_INVALIDO = 'Solo se permiten imágenes de hasta 5 MB.';

/**
 * Los formatos que se aceptan, con **los bytes con los que empieza cada uno**.
 *
 * El `Content-Type` que declara el cliente y la extensión del nombre **no se creen**: los dos los
 * escribe quien sube el archivo. Un `.jpg` que en realidad es un script pasaría las dos
 * verificaciones y fallaría sólo la de los bytes reales.
 *
 * Se llaman *magic numbers* y son los primeros bytes del archivo:
 *
 *   JPEG  FF D8 FF
 *   PNG   89 50 4E 47 0D 0A 1A 0A
 *   GIF   47 49 46 38            ('GIF8')
 *   WEBP  52 49 46 46 .. .. .. .. 57 45 42 50   ('RIFF' + 'WEBP' en el byte 8)
 */
const FIRMAS: { extension: string; bytes: number[]; desplazamiento?: number; segunda?: { bytes: number[]; desplazamiento: number } }[] = [
    { extension: '.jpg', bytes: [0xff, 0xd8, 0xff] },
    { extension: '.png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    { extension: '.gif', bytes: [0x47, 0x49, 0x46, 0x38] },
    {
        extension: '.webp',
        bytes: [0x52, 0x49, 0x46, 0x46],
        segunda: { bytes: [0x57, 0x45, 0x42, 0x50], desplazamiento: 8 }
    }
];

/**
 * El archivo tal cual lo entrega multer.
 *
 * Se declara acá y no se usa `Express.Multer.File` porque **`@types/multer` no está instalado** y
 * agregarlo sería sumar una dependencia por tres propiedades. `multer` sí está —viene con
 * `@nestjs/platform-express`— así que el runtime funciona; lo único que falta son los tipos.
 */
export interface ArchivoSubido {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
}

/** `true` si el búfer empieza con la firma, en el desplazamiento dado. */
const empiezaCon = (buffer: Buffer, bytes: number[], desplazamiento = 0): boolean =>
    buffer.length >= desplazamiento + bytes.length && bytes.every((byte, indice) => buffer[desplazamiento + indice] === byte);

/**
 * La extensión real del archivo según sus primeros bytes, o `null` si no es una imagen conocida.
 *
 * Es lo que hace que el criterio 2 no se pueda evadir renombrando el archivo.
 */
export function extensionReal(buffer: Buffer): string | null {
    for (const firma of FIRMAS) {
        if (!empiezaCon(buffer, firma.bytes, firma.desplazamiento)) {
            continue;
        }

        if (firma.segunda && !empiezaCon(buffer, firma.segunda.bytes, firma.segunda.desplazamiento)) {
            continue;
        }

        return firma.extension;
    }

    return null;
}

/**
 * Almacén de fotografías en disco.
 *
 * La carpeta sale de `FOTOS_RECEPCIONES_DIR` o cae en `apps/api/almacen/recepciones`. Se crea si no
 * existe: pedirle a quien clona el repo que la cree a mano es una nota al pie que nadie lee.
 */
export class AlmacenDeFotos {
    private readonly logger = new Logger(AlmacenDeFotos.name);

    constructor(private readonly carpeta: string) {
        if (!existsSync(this.carpeta)) {
            mkdirSync(this.carpeta, { recursive: true });
        }
    }

    /**
     * Valida y guarda el archivo. Devuelve **la ruta relativa** que va a `RutaArchivo`.
     *
     * Las tres validaciones del criterio 2, en este orden:
     *
     * 1. **que haya archivo** — un `multipart` sin parte de archivo llega como `undefined`;
     * 2. **el tamaño** — el interceptor ya lo limita, pero se vuelve a mirar porque el límite del
     *    interceptor es configuración y esto es la regla;
     * 3. **el tipo real**, por los primeros bytes. No la extensión ni el `Content-Type`: los dos
     *    los escribe quien sube el archivo.
     *
     * **El nombre del archivo no se reusa.** Usar el que sube el usuario es pedir una colisión —o
     * algo peor: `../../` en el nombre, que escribiría fuera de la carpeta—. Va un `randomUUID()`
     * con la extensión que dijeron los bytes.
     */
    guardar(recepcionId: number, archivo: ArchivoSubido | undefined): string {
        if (!archivo || !archivo.buffer || archivo.buffer.length === 0) {
            throw new BadRequestException(MENSAJE_ARCHIVO_INVALIDO);
        }

        if (archivo.size > TAMANIO_MAXIMO || archivo.buffer.length > TAMANIO_MAXIMO) {
            throw new BadRequestException(MENSAJE_ARCHIVO_INVALIDO);
        }

        const extension = extensionReal(archivo.buffer);

        if (!extension) {
            throw new BadRequestException(MENSAJE_ARCHIVO_INVALIDO);
        }

        /*
         * Una carpeta por recepción: con miles de fotos en un solo directorio, listarlo se vuelve
         * lento y encontrar las de una recepción a mano, imposible.
         */
        const subcarpeta = join(this.carpeta, String(recepcionId));

        if (!existsSync(subcarpeta)) {
            mkdirSync(subcarpeta, { recursive: true });
        }

        const nombre = `${randomUUID()}${extension}`;

        /*
         * `new Uint8Array(...)` y no el `Buffer` directo: con el `@types/node` de este proyecto,
         * `Buffer` no encaja en el `ArrayBufferView` que `writeFileSync` declara. La vista sobre el
         * mismo búfer no copia los bytes.
         */
        writeFileSync(join(subcarpeta, nombre), new Uint8Array(archivo.buffer));

        /*
         * La ruta que se guarda es **relativa** y con `/`: es la que el front pide como URL, y una
         * ruta absoluta del servidor no serviría en otra máquina ni en otro sistema.
         */
        return `${recepcionId}/${nombre}`;
    }

    /**
     * Borra el archivo. **No lanza si falla** (§2.e): la fila ya se borró y el criterio 4 se
     * cumplió; un archivo huérfano en disco es molesto, pero romper la operación después de haber
     * borrado la fila dejaría al usuario con un error sobre algo que sí funcionó.
     *
     * Se registra en el log, igual que la bitácora best-effort del #26.
     */
    borrar(rutaRelativa: string | null): void {
        if (!rutaRelativa) {
            return;
        }

        try {
            const absoluta = resolve(this.carpeta, rutaRelativa);

            /*
             * Que la ruta resuelta siga estando **dentro** de la carpeta. `RutaArchivo` sale de la
             * base, pero si alguien la editó a mano con `../..`, esto evita borrar un archivo
             * cualquiera del servidor.
             */
            if (!absoluta.startsWith(resolve(this.carpeta))) {
                this.logger.warn(`Ruta de fotografía fuera del almacén, no se borra: ${rutaRelativa}`);
                return;
            }

            if (existsSync(absoluta)) {
                unlinkSync(absoluta);
            }
        } catch (excepcion) {
            this.logger.error(`No se pudo borrar la fotografía ${rutaRelativa}.`, excepcion instanceof Error ? excepcion.stack : String(excepcion));
        }
    }

}
