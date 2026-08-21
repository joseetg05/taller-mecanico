import { IsDefined, IsInt, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_OBSERVACION_REQUERIDA } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `PATCH /ordenes/:id/estado` (#71).
 *
 * **`MaxLength(300)` es el largo real de `Observaciones`**, no un número redondo: un DTO más ancho que
 * su columna convierte un mensaje de validación en un 500 (el defecto que el #53 pagó tres veces).
 *
 * `estadoOrdenId` es un id **del servidor** (§11.5 de la guía): el desplegable se llena con
 * `GET /ordenes/catalogos/estados`, no con una constante del front. El catálogo arranca en 1002.
 */
export class CambiarEstadoOrdenDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    estadoOrdenId: number;

    /** Criterio 2. `@MinLength(1)` con el literal: una observación en blanco no es una observación. */
    @IsDefined({ message: MENSAJE_OBSERVACION_REQUERIDA })
    @IsString({ message: MENSAJE_OBSERVACION_REQUERIDA })
    @MinLength(1, { message: MENSAJE_OBSERVACION_REQUERIDA })
    @MaxLength(300)
    @SinEtiquetas()
    observaciones: string;
}
