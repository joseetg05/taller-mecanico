import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_SIN_RESOLUCION } from '../mensajes';

/** El largo real de `ReclamosGarantias.Resolucion`, medido en `sys.columns`. */
export const LARGO_RESOLUCION = 300;

/**
 * Resolución de un reclamo (#117).
 *
 * **No hay campo «resultado»**: el resultado *es* el estado —`Procede` o `No procede`—, porque
 * `ReclamosGarantias` no tiene columna propia para él.
 */
export class ResolverReclamoDto {
    @IsInt()
    @ApiProperty({ type: Number, required: true, description: 'Procede o No procede. Pendiente no es resolver.' })
    estadoReclamoGarantiaId: number;

    @IsString()
    @IsNotEmpty({ message: MENSAJE_SIN_RESOLUCION })
    @MaxLength(LARGO_RESOLUCION)
    @ApiProperty({ type: String, required: true })
    resolucion: string;

    /** `datetime2`: **sí** es un instante y se normaliza con `aUtc` (§11.3). */
    @IsOptional()
    @IsString()
    @ApiProperty({ type: String, required: false })
    fechaResolucion?: string;

    /**
     * Criterio 2 — generar la orden de garantía, **con las líneas en cero**.
     *
     * Sólo se puede cuando la garantía viene de una orden de trabajo: de ahí salen el vehículo y la
     * cotización, que `OrdenesTrabajo` exige.
     */
    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false })
    generarOrden?: boolean;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiProperty({ type: String, required: false })
    observacionesOrden?: string;
}
