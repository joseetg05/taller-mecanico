import { IsDefined, IsNumber, Max, Min } from 'class-validator';
import { MENSAJE_PRECIO_INVALIDO } from '../mensajes';

/** `decimal(9,2)`: siete enteros y dos decimales. Un DTO más ancho daría un 500 en vez de un 400. */
const PRECIO_MAXIMO = 9999999.99;

/**
 * Cuerpo de `PATCH /servicios/:id/precio` (#79).
 *
 * **Endpoint aparte del catálogo** y clave aparte: el criterio 1 distingue «modificar el servicio» de
 * «modificar su precio», así que el `PATCH` general del #78 no debe declarar este campo.
 */
export class ActualizarPrecioDto {
    /** Criterio 5: el literal del criterio en el `@Min`, porque es el mensaje que el usuario ve. */
    @IsDefined({ message: MENSAJE_PRECIO_INVALIDO })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: MENSAJE_PRECIO_INVALIDO })
    @Min(0.01, { message: MENSAJE_PRECIO_INVALIDO })
    @Max(PRECIO_MAXIMO)
    precioBase: number;
}
