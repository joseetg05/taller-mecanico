import { CallHandler, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Request } from 'express';
import { tap } from 'rxjs/operators';
import { NotificacionesService } from './notificaciones.service';

const METODOS_QUE_ESCRIBEN = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * Envío automático de correo, ampliando el #120: en vez de depender de un barrido o un botón aparte, se
 * intenta mandar las notificaciones pendientes después de **cualquier** petición que escribe.
 *
 * Es un único punto para los ~8 lugares que generan notificaciones hoy (barridos y por evento, ver
 * `docs/TIQUETE-118.md` §2.b), en vez de repetir la llamada en cada módulo — y cualquier notificación
 * nueva que se agregue después queda cubierta sin tocar este archivo.
 *
 * **Best-effort, igual que `enviarPendientes()`**: corre después de que la petición ya respondió (`tap`,
 * no se espera), y un fallo de correo queda sólo en el log — nunca afecta la respuesta que lo disparó.
 *
 * Sobre los tipos: la clase **no declara `implements NestInterceptor`**, `intercept` devuelve
 * `unknown` en vez de `Observable<unknown>`, y `.pipe()` se llama sobre un `as any` — mismo motivo que
 * `InterceptorDeFoto` (`recepciones/interceptor-de-foto.ts`): `rxjs` está resuelto dos veces en este
 * monorepo (la raíz y `apps/api`), así que el `Observable` de `siguiente.handle()` y el `tap` importado
 * acá son tipos distintos para TypeScript aunque sean la misma clase en tiempo de ejecución. Nest sólo
 * necesita que el objeto tenga `intercept` y que lo que devuelva sea, en tiempo de ejecución, un
 * `Observable` de verdad — que lo es.
 */
@Injectable()
export class EnvioAutomaticoDeCorreoInterceptor {
    private readonly logger = new Logger(EnvioAutomaticoDeCorreoInterceptor.name);

    constructor(private readonly notificaciones: NotificacionesService) {}

    intercept(contexto: ExecutionContext, siguiente: CallHandler): unknown {
        const peticion = contexto.switchToHttp().getRequest<Request>();

        if (!METODOS_QUE_ESCRIBEN.has(peticion.method)) {
            return siguiente.handle();
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- ver el comentario de la clase
        return (siguiente.handle() as any).pipe(
            tap(() => {
                this.notificaciones.enviarPendientes().catch((error: unknown) => {
                    this.logger.error('Fallo al enviar automáticamente las notificaciones pendientes por correo.', error as Error);
                });
            })
        );
    }
}
