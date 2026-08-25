import { IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MENSAJE_PRECIO_INVALIDO } from '../mensajes';

/** `decimal(9,2)`: siete enteros y dos decimales. */
const PRECIO_MAXIMO = 9999999.99;

/**
 * Cuerpo de `PATCH /servicios/:id` (#78).
 *
 * PATCH parcial: todos los campos son opcionales. NULL o ausente = no tocar.
 */
export class ActualizarServicioDto {
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(15)
    codigoInterno?: string;

    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    nombre?: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    descripcion?: string;

    @IsOptional()
    @IsNumber({}, { message: 'Debe completar los campos obligatorios.' })
    categoriaServicioId?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: MENSAJE_PRECIO_INVALIDO })
    @Min(0.01, { message: MENSAJE_PRECIO_INVALIDO })
    @Max(PRECIO_MAXIMO)
    precioBase?: number;

    @IsOptional()
    @IsNumber({}, { message: 'Debe completar los campos obligatorios.' })
    impuestoId?: number;

    @IsOptional()
    estado?: boolean;
}
