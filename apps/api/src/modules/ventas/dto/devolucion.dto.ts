import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDefined, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO } from '../mensajes';

/**
 * El cuerpo de la devolución (#103).
 *
 * **`cantidad` es opcional y hoy la pantalla no la manda.** `DevolucionesVentas` no tiene columna de
 * cantidad, así que se devuelve la línea completa; el parámetro existe para poder validar el criterio 2
 * el día que la columna llegue.
 */
export class RegistrarDevolucionDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, description: 'La línea de la venta que se devuelve, completa.' })
    detalleVentaId: number;

    /* `@IsDefined` primero por `stopAtFirstError` (§5.2). */
    @IsDefined({ message: MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO })
    /* `DevolucionesVentas.Motivo` es `varchar(300)`. */
    @MaxLength(300)
    @ApiProperty({ type: String, maxLength: 300 })
    motivo: string;

    @IsOptional()
    @IsNumber()
    @IsPositive()
    @ApiPropertyOptional({ type: Number, description: 'No se guarda: la tabla no tiene columna. Sólo valida el criterio 2.' })
    cantidad?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    bodegaId?: number;
}
