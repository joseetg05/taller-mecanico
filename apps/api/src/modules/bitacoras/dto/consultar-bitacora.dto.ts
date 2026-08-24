import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * Filtros de AUD-03: usuario, módulo, acción y fecha, todos opcionales. La búsqueda,
 * el orden y la paginación los resuelve `sp_Bitacoras_Listar` en la base (criterio 6
 * del #135, aplicado porque este procedimiento es nuevo de este bloque).
 */
export class ConsultarBitacoraDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @ApiProperty({ type: Number, required: false })
    usuarioId?: number;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    @ApiProperty({ type: String, required: false })
    modulo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    @ApiProperty({ type: String, required: false })
    accion?: string;

    /** Fecha del taller, no UTC (§11.3 de la guía técnica): el SP hace la traducción. */
    @IsOptional()
    @IsDateString()
    @ApiProperty({ type: String, required: false, example: '2026-08-01' })
    desde?: string;

    @IsOptional()
    @IsDateString()
    @ApiProperty({ type: String, required: false, example: '2026-08-31' })
    hasta?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    @ApiProperty({ type: String, required: false })
    busqueda?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @ApiProperty({ type: Number, required: false })
    pagina?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @ApiProperty({ type: Number, required: false })
    tamanioPagina?: number;

    @IsOptional()
    @IsString()
    @ApiProperty({ type: String, required: false, enum: ['fecha_asc'] })
    orden?: string;
}
