import { BadRequestException, CallHandler, ExecutionContext, Injectable, PayloadTooLargeException, mixin } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MENSAJE_ARCHIVO_INVALIDO, TAMANIO_MAXIMO } from './fotos.almacen';

/**
 * El interceptor de subida de una fotografía (#54, criterio 2).
 *
 * Envuelve a `FileInterceptor` para **traducir su error de tamaño al literal del criterio**.
 *
 * Por qué hace falta: `limits.fileSize` de multer corta la subida y lanza un
 * `PayloadTooLargeException`, que responde `413 'File too large'`. Correcto como HTTP, pero **no es
 * el texto que el criterio pide** —`'Solo se permiten imágenes de hasta 5 MB.'`— y el usuario vería
 * un mensaje en inglés del middleware.
 *
 * La alternativa era subir el límite del interceptor y dejar que `AlmacenDeFotos` rechace con el
 * mensaje correcto, pero entonces un archivo de 500 MB se cargaría entero en memoria antes de que
 * alguien lo mire. **El límite tiene que estar en el interceptor; lo que se cambia es el mensaje.**
 *
 * `mixin` es el patrón que la documentación de Nest usa para envolver `FileInterceptor` sin perder
 * la inyección.
 *
 * Sobre los tipos: el método **no declara `implements NestInterceptor`** y devuelve `unknown`. No es
 * pereza — `rxjs` está resuelto dos veces en este monorepo (la raíz y `apps/api`), así que el
 * `Observable` de la firma de Nest y el que devuelve `FileInterceptor` son tipos distintos para
 * TypeScript aunque sean la misma clase en tiempo de ejecución. Nest sólo necesita que el objeto
 * tenga `intercept`.
 */
export function InterceptorDeFoto(campo: string) {
    @Injectable()
    class Interceptor {
        /*
         * `readonly` sin `private`: TypeScript no deja miembros privados en una clase anónima
         * exportada (`TS4094`), y esta clase se devuelve desde una función.
         */
        readonly interno = new (FileInterceptor(campo, {
            /*
             * `files: 1` además del tamaño: sin eso, alguien podría mandar cien partes de archivo en
             * un solo `multipart` y el tope de 5 MB se aplicaría a cada una por separado.
             */
            limits: { fileSize: TAMANIO_MAXIMO, files: 1 }
        }))();

        async intercept(contexto: ExecutionContext, siguiente: CallHandler): Promise<unknown> {
            try {
                return await this.interno.intercept(contexto, siguiente);
            } catch (excepcion) {
                /*
                 * El 413 de multer se convierte en el 400 del criterio. **Sólo ése**: cualquier otro
                 * error se propaga tal cual, porque tapar un fallo desconocido con «solo se permiten
                 * imágenes» mandaría a buscar el problema en el lugar equivocado.
                 */
                if (excepcion instanceof PayloadTooLargeException) {
                    throw new BadRequestException(MENSAJE_ARCHIVO_INVALIDO);
                }

                throw excepcion;
            }
        }
    }

    return mixin(Interceptor);
}
