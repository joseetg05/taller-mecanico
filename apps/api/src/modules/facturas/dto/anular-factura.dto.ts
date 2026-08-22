import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MENSAJE_MOTIVO_ANULACION_FACTURA } from '../mensajes';

/**
 * El cuerpo de la anulación (#108).
 *
 * El criterio 1 sólo pide confirmación, pero el criterio 3 pide la bitácora **con el motivo**: por lo
 * tanto el motivo **es obligatorio**, aunque el criterio 1 no lo nombre.
 */
export class AnularFacturaDto {
    /* `@IsDefined` primero por `stopAtFirstError` (§5.2). */
    @IsDefined({ message: MENSAJE_MOTIVO_ANULACION_FACTURA })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_MOTIVO_ANULACION_FACTURA })
    /* `Bitacoras.Descripcion` es `varchar(300)` (§11.7). */
    @MaxLength(300)
    @ApiProperty({ type: String, maxLength: 300 })
    motivo: string;
}
