import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_SIN_DESCRIPCION } from '../mensajes';

/** El largo real de `ReclamosGarantias.DescripcionProblema`, medido en `sys.columns`. */
export const LARGO_DESCRIPCION_PROBLEMA = 300;

/**
 * Alta de reclamo de garantía (#116).
 *
 * `DescripcionProblema` **es nullable en la base**: la obligatoriedad del criterio 3 la ponen este DTO y
 * el procedimiento. Que la tabla lo permita no significa que el sistema deba.
 */
export class CrearReclamoDto {
    @IsInt()
    @ApiProperty({ type: Number, required: true })
    garantiaId: number;

    @IsString()
    @IsNotEmpty({ message: MENSAJE_SIN_DESCRIPCION })
    @MaxLength(LARGO_DESCRIPCION_PROBLEMA)
    @ApiProperty({ type: String, required: true })
    descripcionProblema: string;

    /**
     * Criterio 2 — la confirmación de que la garantía está vencida y se registra igual.
     *
     * **La regla vive en el servidor**: sin este campo, una garantía vencida devuelve 409 con el literal
     * del criterio. Una advertencia que sólo existe en la pantalla la saltea cualquier `curl`.
     */
    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false })
    confirmadoVencida?: boolean;

    /** `datetime2`: **sí** es un instante y se normaliza con `aUtc` (§11.3). */
    @IsOptional()
    @IsString()
    @ApiProperty({ type: String, required: false })
    fechaReclamo?: string;
}
