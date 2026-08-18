import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

/** Lo que el guard deja en la petición una vez validada la sesión. */
export interface UsuarioDeLaPeticion {
    usuarioId: number;
    permisos: string[];
}

/** La petición con la sesión ya resuelta por `PermisosGuard`. */
export interface PeticionAutenticada extends Request {
    usuarioAutenticado?: UsuarioDeLaPeticion;
}

/**
 * Inyecta el usuario de la sesión en un handler:
 *
 *     sesion(@UsuarioActual() actual: UsuarioDeLaPeticion) { ... }
 *
 * Siempre viene definido dentro de un endpoint protegido: si no hubiera sesión, el
 * guard ya habría respondido 401.
 */
export const UsuarioActual = createParamDecorator((_datos: unknown, contexto: ExecutionContext): UsuarioDeLaPeticion | undefined => {
    return contexto.switchToHttp().getRequest<PeticionAutenticada>().usuarioAutenticado;
});
