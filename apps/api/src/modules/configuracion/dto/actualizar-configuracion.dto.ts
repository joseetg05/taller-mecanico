import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

/**
 * `PATCH /configuracion` (#130-#132, CFG-01 a CFG-06). Todos los campos son opcionales:
 * ausente deja la columna como está (mismo patrón que `ActualizarPermisoDto`). `''` en
 * `identificacionJuridica` o `rutaLogotipo` los limpia a `NULL` — son las dos columnas
 * nullable del esquema; el resto son `NOT NULL` y `''` las rechaza el CHECK de la base.
 */
export class ActualizarConfiguracionDto {
    @IsOptional()
    @IsString()
    @MaxLength(150)
    @ApiPropertyOptional({ type: String })
    nombreTaller?: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    @ApiPropertyOptional({ type: String, description: 'Cédula jurídica. `\'\'` la limpia.' })
    identificacionJuridica?: string;

    @IsOptional()
    @IsString()
    @MaxLength(200)
    @ApiPropertyOptional({ type: String })
    direccion?: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    @ApiPropertyOptional({ type: String })
    telefono?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    @ApiPropertyOptional({ type: String })
    correo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiPropertyOptional({ type: String, description: 'Ruta del logotipo ya subido. `\'\'` la limpia.' })
    rutaLogotipo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(10)
    @ApiPropertyOptional({ type: String, example: 'CRC' })
    moneda?: string;

    /** CFG-03 con el alcance del #131: un formato/prefijo común, no uno por documento (ver `docs/DUDAS-121-136.md`). */
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @ApiPropertyOptional({ type: String, example: 'XXX-AAAA-0000' })
    formatoCodigos?: string;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(100)
    @ApiPropertyOptional({ type: Number, description: 'Porcentaje, 0 a 100.' })
    limiteDescuentos?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(100)
    @ApiPropertyOptional({ type: Number, description: 'Porcentaje, 0 a 100.' })
    porcentajeImpuestoDefault?: number;

    /** `HH:mm` o `HH:mm:ss`: lo que la base espera para `TIME`. */
    @IsOptional()
    @IsString()
    @Matches(/^\d{2}:\d{2}(:\d{2})?$/, { message: 'El horario debe tener el formato HH:mm.' })
    @ApiPropertyOptional({ type: String, example: '08:00' })
    horarioApertura?: string;

    @IsOptional()
    @IsString()
    @Matches(/^\d{2}:\d{2}(:\d{2})?$/, { message: 'El horario debe tener el formato HH:mm.' })
    @ApiPropertyOptional({ type: String, example: '17:00' })
    horarioCierre?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    @ApiPropertyOptional({ type: Number, description: 'Días de garantía por defecto.' })
    plazoGarantiasDefault?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number })
    existenciaMinimaDefault?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number })
    costoManoObraHoraDefault?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    @ApiPropertyOptional({ type: Number })
    maxIntentosFallidosSesion?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    @ApiPropertyOptional({ type: Number })
    minutosBloqueoSesion?: number;
}

/** Monedas que hoy tiene sentido ofrecer en la pantalla; el CHECK de la base no restringe el valor. */
export const MONEDAS_SUGERIDAS = ['CRC', 'USD'] as const;
