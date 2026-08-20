import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { MENSAJE_ERROR_INTERNO } from '../mensajes';

/**
 * Da una forma única a todos los errores y evita filtrar detalles internos.
 *
 * El formato coincide con lo que ya espera el front: `{ message }` (string o array),
 * ver `apps/web/services/api/cliente.ts`.
 */
@Catch()
export class FiltroDeExcepciones implements ExceptionFilter {
    private readonly logger = new Logger(FiltroDeExcepciones.name);

    catch(excepcion: unknown, host: ArgumentsHost): void {
        const contexto = host.switchToHttp();
        const respuesta = contexto.getResponse<Response>();
        const peticion = contexto.getRequest<Request>();

        const esHttp = excepcion instanceof HttpException;
        const estado = esHttp ? excepcion.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

        // Criterio 5 de la #39: el literal exacto del RNF-009, y el único texto que ve
        // el cliente cuando el error no es una HttpException. El detalle va al log de
        // abajo, nunca a la respuesta.
        let mensaje: string | string[] = MENSAJE_ERROR_INTERNO;

        if (esHttp) {
            const cuerpo = excepcion.getResponse();
            mensaje = typeof cuerpo === 'string' ? cuerpo : ((cuerpo as { message?: string | string[] }).message ?? excepcion.message);
        }

        // Los 5xx se registran completos; los 4xx son esperables y no ensucian el log.
        if (estado >= HttpStatus.INTERNAL_SERVER_ERROR) {
            this.logger.error(`${peticion.method} ${peticion.url}`, excepcion instanceof Error ? excepcion.stack : String(excepcion));
        }

        respuesta.status(estado).json({
            statusCode: estado,
            message: mensaje,
            path: peticion.url,
            timestamp: new Date().toISOString()
        });
    }
}
