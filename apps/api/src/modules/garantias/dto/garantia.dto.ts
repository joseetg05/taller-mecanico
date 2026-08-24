import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsInt, IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_FALTA_FECHA_INICIO } from '../mensajes';

/**
 * Alta de garantía (#114).
 *
 * Las fechas viajan como **día suelto** (`YYYY-MM-DD`) y **no se convierten de zona**: las columnas son
 * `date`, y aplicarles `aUtc` las correría un día entero. Es la única parte del proyecto donde la
 * conversión sobra (§11.3).
 */
export class CrearGarantiaDto {
    @IsISO8601({ strict: false }, { message: MENSAJE_FALTA_FECHA_INICIO })
    @ApiProperty({ type: String, required: true, example: '2026-08-21' })
    fechaInicio: string;

    @IsOptional()
    @IsISO8601({ strict: false })
    @ApiProperty({ type: String, required: false, description: 'Si falta, se calcula con el plazo configurado.' })
    fechaVencimiento?: string;

    @IsOptional()
    @IsInt()
    @ApiProperty({ type: Number, required: false })
    ordenTrabajoId?: number;

    @IsOptional()
    @IsInt()
    @ApiProperty({ type: Number, required: false })
    ventaId?: number;

    @IsOptional()
    @IsInt()
    @ApiProperty({ type: Number, required: false })
    estadoGarantiaId?: number;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    @ApiProperty({ type: String, required: false })
    condiciones?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    @ApiProperty({ type: String, required: false })
    observaciones?: string;

    /** Criterio 2: varios tipos a la vez. Los repetidos los descarta el procedimiento. */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1)
    @IsInt({ each: true })
    @ApiProperty({ type: [Number], required: false })
    coberturas?: number[];
}
