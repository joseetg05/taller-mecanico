import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsInt, IsNumber, IsOptional, IsPositive, IsString, MaxLength, ValidateNested } from 'class-validator';
import { MENSAJE_SIN_FORMAS } from '../mensajes';

/**
 * Una forma de pago dentro del cobro (#111, criterio 2).
 *
 * El pago combinado son **N de estas**, que terminan en N filas de `PagosFacturas` en la misma
 * transacción. El esquema no tiene cómo agruparlas: ver la cabecera de `sql/procedimientos/pagos.sql`.
 */
export class FormaDelPagoDto {
    @IsInt()
    @ApiProperty({ type: Number, required: true })
    formaPagoId: number;

    @IsNumber({ maxDecimalPlaces: 2 })
    @IsPositive()
    @ApiProperty({ type: Number, required: true })
    monto: number;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    @ApiProperty({ type: String, required: false })
    numeroReferencia?: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiProperty({ type: String, required: false })
    observaciones?: string;
}

export class RegistrarPagoDto {
    @IsNumber({ maxDecimalPlaces: 2 })
    @IsPositive()
    @ApiProperty({ type: Number, required: true })
    monto: number;

    @IsArray()
    @ArrayMinSize(1, { message: MENSAJE_SIN_FORMAS })
    @ValidateNested({ each: true })
    @Type(() => FormaDelPagoDto)
    @ApiProperty({ type: [FormaDelPagoDto], required: true })
    formas: FormaDelPagoDto[];

    /**
     * Opcional: si no viene, la pone el procedimiento con `SYSUTCDATETIME()`.
     *
     * El criterio 1 la pide como dato del formulario, así que se acepta; viaja como instante ISO y se
     * normaliza con `aUtc` antes del `EXEC` (§11.3).
     */
    @IsOptional()
    @IsString()
    @ApiProperty({ type: String, required: false })
    fechaHora?: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiProperty({ type: String, required: false })
    observaciones?: string;
}
