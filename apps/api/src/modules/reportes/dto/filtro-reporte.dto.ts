import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Min } from 'class-validator';

/** Formatos de salida que un reporte acepta (criterio de exportación del #121). */
export const FORMATOS_REPORTE = ['json', 'csv'] as const;
export type FormatoReporte = (typeof FORMATOS_REPORTE)[number];

/**
 * Filtros comunes a los reportes (RF-068: "filtros por fechas, estados, clientes, empleados,
 * productos y servicios"). Cada reporte de #122 a #125 extiende esta clase con los filtros que
 * de verdad usa — ningún reporte tiene los seis a la vez, y forzarlos todos en la base habría
 * hecho que la mayoría quedaran sin uso (la misma trampa 6 de `clientes.sql`: un filtro que
 * nadie usa es código muerto que el próximo cree necesario).
 *
 * `desde`/`hasta` son fecha del taller, no UTC (§11.3 de la guía técnica): cada procedimiento
 * hace la traducción, con el mismo patrón que `sp_Facturas_Listar`/`sp_Bitacoras_Listar`.
 */
export class FiltroReporteDto {
    @IsOptional()
    @IsDateString()
    @ApiPropertyOptional({ type: String, example: '2026-08-01' })
    desde?: string;

    @IsOptional()
    @IsDateString()
    @ApiPropertyOptional({ type: String, example: '2026-08-31' })
    hasta?: string;

    @IsOptional()
    @IsIn(FORMATOS_REPORTE)
    @ApiPropertyOptional({ enum: FORMATOS_REPORTE, default: 'json', description: 'json devuelve las filas; csv devuelve un archivo descargable.' })
    formato?: FormatoReporte;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @ApiPropertyOptional({ type: Number })
    pagina?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @ApiPropertyOptional({ type: Number })
    tamanioPagina?: number;
}
