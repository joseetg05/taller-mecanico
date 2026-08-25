import { IsDefined, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MENSAJE_PRECIO_INVALIDO } from '../mensajes';

/** `decimal(9,2)`: siete enteros y dos decimales. */
const PRECIO_MAXIMO = 9999999.99;

/**
 * Cuerpo de `POST /servicios` (#78).
 *
 * Todos los campos obligatorios del criterio de aceptación.
 */
export class CrearServicioDto {
    @IsDefined({ message: 'Debe completar los campos obligatorios.' })
    @IsString({ message: 'Debe completar los campos obligatorios.' })
    @MinLength(1, { message: 'Debe completar los campos obligatorios.' })
    @MaxLength(15)
    codigoInterno!: string;

    @IsDefined({ message: 'Debe completar los campos obligatorios.' })
    @IsString({ message: 'Debe completar los campos obligatorios.' })
    @MinLength(1, { message: 'Debe completar los campos obligatorios.' })
    @MaxLength(100)
    nombre!: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    descripcion?: string;

    @IsDefined({ message: 'Debe completar los campos obligatorios.' })
    @IsNumber({}, { message: 'Debe completar los campos obligatorios.' })
    categoriaServicioId!: number;

    @IsDefined({ message: MENSAJE_PRECIO_INVALIDO })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: MENSAJE_PRECIO_INVALIDO })
    @Min(0.01, { message: MENSAJE_PRECIO_INVALIDO })
    @Max(PRECIO_MAXIMO)
    precioBase!: number;

    @IsDefined({ message: 'Debe completar los campos obligatorios.' })
    @IsNumber({}, { message: 'Debe completar los campos obligatorios.' })
    impuestoId!: number;

    @IsOptional()
    estado?: boolean;
}
