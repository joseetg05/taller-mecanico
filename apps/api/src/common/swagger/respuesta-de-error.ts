import { ApiProperty } from '@nestjs/swagger';

/**
 * La forma **única** de todos los errores de la API, tal como la escribe
 * `FiltroDeExcepciones`.
 *
 * Existe sólo para que Swagger la muestre: el filtro no usa esta clase. Si el filtro
 * cambia de forma, hay que cambiarla acá también — está anotado en los dos archivos.
 */
export class RespuestaDeError {
    @ApiProperty({ example: 409, description: 'El código HTTP, repetido en el cuerpo para el cliente que sólo lee JSON.' })
    statusCode: number;

    @ApiProperty({
        description:
            'El mensaje para el usuario. Es **un arreglo** cuando el error viene del `ValidationPipe` —un texto por campo— y **una cadena** cuando lo lanza una regla de negocio.',
        oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
        example: 'Solo se puede cotizar un diagnóstico aprobado.'
    })
    message: string | string[];

    @ApiProperty({ example: '/api/cotizaciones', description: 'La ruta que falló, para poder rastrearla en el log.' })
    path: string;

    @ApiProperty({ example: '2026-08-21T06:22:31.487Z', description: 'Cuándo ocurrió, en ISO 8601 y UTC.' })
    timestamp: string;
}
