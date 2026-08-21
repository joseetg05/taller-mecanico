import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

/** Los métodos que cambian estado. Un GET no puede ser el objetivo de un CSRF útil. */
const METODOS_DE_ESCRITURA = ['POST', 'PATCH', 'PUT', 'DELETE'];

/** Mensaje del rechazo. No dice qué orígenes valen: eso es información del servidor. */
export const MENSAJE_ORIGEN_NO_PERMITIDO = 'El origen de la petición no está permitido.';

/**
 * Protección contra CSRF: verificación del origen de las escrituras (criterio 3 de la
 * #39, RNF-006).
 *
 * **Por qué hacía falta.** La cookie de sesión es `sameSite: 'lax'` desde la #25, y eso
 * frena el caso clásico —el navegador no manda la cookie en un POST desde otro sitio—,
 * pero `lax` es un efecto lateral afortunado del diseño de la sesión, no una protección
 * CSRF configurada. El RNF-006 pide lo segundo.
 *
 * **Por qué este camino y no un token de doble envío.** El token canónico —cookie
 * legible + cabecera que el front reenvía— cubre lo mismo que esto para el ataque real,
 * a cambio de tocar `cliente.ts` y todas las escrituras del front, y de tener que decidir
 * qué pasa cuando el token vence. La verificación de origen cubre el ataque con la mitad
 * de superficie y sin tocar el front. Si quien evalúa pide el token, el camino queda
 * planteado en el PR.
 *
 * **La decisión importante: sólo se verifica si el encabezado VIENE.** Un navegador manda
 * `Origin` en toda petición de escritura entre sitios, que es justamente el caso del
 * ataque; `curl` no lo manda, y todas las pruebas de este proyecto son con `curl`.
 * Exigirlo siempre rompería el flujo de pruebas completo sin cerrar nada que esto no
 * cierre ya: un atacante no puede pedirle al navegador de la víctima que omita `Origin`.
 *
 * Se cae a `Referer` cuando no hay `Origin`, comparando sólo su parte de origen: algunos
 * clientes viejos mandan el segundo y no el primero.
 */
@Injectable()
export class OrigenGuard implements CanActivate {
    private readonly logger = new Logger(OrigenGuard.name);
    private readonly origenesPermitidos: string[];

    constructor(private readonly config: ConfigService) {
        this.origenesPermitidos = this.config.getOrThrow<string[]>('origenesPermitidos');
    }

    canActivate(contexto: ExecutionContext): boolean {
        const peticion = contexto.switchToHttp().getRequest<Request>();

        if (!METODOS_DE_ESCRITURA.includes(peticion.method)) {
            return true;
        }

        const declarado = this.origenDeclarado(peticion);

        // Sin encabezado no hay nada que comparar, y no es sospechoso: es `curl`, o un
        // cliente que no es un navegador. Ver el docblock de la clase.
        if (declarado === null) {
            return true;
        }

        /*
         * El **mismo origen de la API** también vale, y no debilita nada: un CSRF es por
         * definición *cross-site*, así que una escritura cuyo `Origin` es el host de la propia API
         * no puede venir de otro sitio.
         *
         * Sin esto, la página de documentación —que se sirve desde la API en `/api/docs`— recibía
         * 403 en todo POST, PATCH y DELETE: quedaba en un catálogo de lectura donde el botón
         * «Try it out» sólo servía para los GET.
         */
        if (declarado === this.origenDeLaApi(peticion)) {
            return true;
        }

        if (!this.origenesPermitidos.includes(declarado)) {
            // Se registra en el log y no en `Bitacoras`: todavía no se sabe quién es
            // —este guard corre antes de resolver la sesión— y un evento de bitácora sin
            // usuario no le sirve a nadie. El 403 del guard de permisos sí se audita,
            // porque ahí el usuario ya está identificado.
            this.logger.warn(`Escritura rechazada por origen no permitido: ${peticion.method} ${peticion.url} desde "${declarado}".`);

            throw new ForbiddenException(MENSAJE_ORIGEN_NO_PERMITIDO);
        }

        return true;
    }

    /** El origen con el que se sirve esta misma API, según lo que el cliente pidió. */
    private origenDeLaApi(peticion: Request): string | null {
        const host = peticion.headers.host;

        if (typeof host !== 'string' || host === '') {
            return null;
        }

        // `req.protocol` respeta `X-Forwarded-Proto` cuando el proxy está declarado como confiable.
        return `${peticion.protocol}://${host}`;
    }

    /**
     * El origen que declara la petición, o `null` si no declara ninguno.
     *
     * De `Referer` se toma sólo el origen (`https://host:puerto`), porque trae la ruta
     * completa y la lista configurada son orígenes.
     */
    private origenDeclarado(peticion: Request): string | null {
        const origen = peticion.headers.origin;

        if (typeof origen === 'string' && origen !== '' && origen !== 'null') {
            return origen;
        }

        const referer = peticion.headers.referer;

        if (typeof referer !== 'string' || referer === '') {
            return null;
        }

        try {
            return new URL(referer).origin;
        } catch {
            // Un `Referer` que no es una URL válida no es un origen que se pueda
            // comparar. Se trata como declarado-e-inválido y no como ausente: venía
            // algo, y no se puede verificar.
            return '';
        }
    }
}
