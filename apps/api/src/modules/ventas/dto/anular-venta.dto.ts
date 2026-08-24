import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MENSAJE_MOTIVO_ANULACION_VENTA } from '../mensajes';

/**
 * El cuerpo de la anulación (#104, criterio 2).
 *
 * El motivo **queda sólo en la bitácora**: `Ventas` no tiene `MotivoAnulacion`.
 */
export class AnularVentaDto {
    /* `@IsDefined` primero por `stopAtFirstError` (§5.2). */
    @IsDefined({ message: MENSAJE_MOTIVO_ANULACION_VENTA })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_MOTIVO_ANULACION_VENTA })
    /* `Bitacoras.Descripcion` es `varchar(300)`: el DTO dice lo mismo o el usuario recibe un 500 (§11.7). */
    @MaxLength(300)
    @ApiProperty({ type: String, maxLength: 300 })
    motivo: string;
}
