import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MENSAJE_MOTIVO_ANULACION_REQUERIDO } from '../mensajes';

/**
 * El cuerpo de la anulación (#99, criterio 2).
 *
 * **No lleva ninguna bandera de autorización**: la del criterio 4 sale del permiso de la sesión
 * (`inventario/autorizar-negativo`). Una bandera del cuerpo no autoriza nada.
 */
export class AnularCompraDto {
    /* `@IsDefined` primero por `stopAtFirstError` (§5.2). */
    @IsDefined({ message: MENSAJE_MOTIVO_ANULACION_REQUERIDO })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_MOTIVO_ANULACION_REQUERIDO })
    /* `Bitacoras.Descripcion` es `varchar(300)`: el DTO dice lo mismo o el usuario recibe un 500 (§11.7). */
    @MaxLength(300)
    @ApiProperty({ type: String, maxLength: 300, description: 'Queda en la bitácora: `Compras` no tiene columna de motivo.' })
    motivo: string;
}
