import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { RespuestaDeError } from './respuesta-de-error';

/**
 * Las respuestas que **todo endpoint protegido** puede devolver, en un solo decorador.
 *
 * Están en los tres casos que el proyecto produce de verdad:
 *
 * - **401**: no hay sesión, o el guard la dio por muerta (usuario o rol desactivado).
 * - **403**: hay sesión pero al usuario le falta la clave de permiso del endpoint.
 * - **500**: cualquier fallo inesperado, siempre con el literal de `MENSAJE_ERROR_INTERNO`
 *   y nunca con el detalle interno.
 *
 * Repetirlas endpoint por endpoint sería ochenta veces el mismo bloque, y la primera vez
 * que alguien cambiara un texto quedarían desparejas.
 */
export const ApiErroresDeSesion = () =>
    applyDecorators(
        ApiResponse({ status: 401, description: 'No autenticado: falta la cookie de sesión o el servidor ya la invalidó.', type: RespuestaDeError }),
        ApiResponse({ status: 403, description: 'Autenticado pero sin el permiso que el endpoint exige.', type: RespuestaDeError }),
        ApiResponse({ status: 500, description: 'Error inesperado. El cuerpo trae siempre el mismo literal, sin detalles internos.', type: RespuestaDeError })
    );

/** Un 400 de validación del `ValidationPipe` o de una regla del DTO. */
export const ApiErrorDeValidacion = (descripcion = 'Datos inválidos o incompletos. El `message` es un arreglo con un texto por campo.') =>
    ApiResponse({ status: 400, description: descripcion, type: RespuestaDeError });

/** Un 404 de recurso inexistente, con el literal del módulo. */
export const ApiErrorNoEncontrado = (descripcion = 'El registro no existe.') => ApiResponse({ status: 404, description: descripcion, type: RespuestaDeError });

/** Un 409 de conflicto: una regla de negocio que impide la operación en ese momento. */
export const ApiErrorDeConflicto = (descripcion: string) => ApiResponse({ status: 409, description: descripcion, type: RespuestaDeError });
