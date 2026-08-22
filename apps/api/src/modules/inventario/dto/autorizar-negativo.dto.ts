import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDefined, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO } from '../mensajes';

/**
 * El cuerpo de la autorización de existencia negativa (#93, criterio 3).
 *
 * **`permiteNegativo` no existe acá a propósito.** La autorización sale del permiso de la sesión
 * —`inventario/autorizar-negativo`, que valida el guard—: una bandera del cuerpo no autoriza nada, y
 * el procedimiento la fija en `1` porque eso es lo que este endpoint significa.
 */
export class AutorizarNegativoDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    productoId: number;

    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    bodegaId: number;

    /** Del servidor, nunca de una constante del front (§11.5): los ids son los de la base. */
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, description: 'Del catálogo `GET /inventario/tipos-movimiento`.' })
    tipoMovimientoId: number;

    /** Siempre **positiva**: el signo lo pone el tipo (§2.e del #87). */
    @IsDefined()
    @IsNumber()
    @IsPositive()
    @ApiProperty({ type: Number, description: 'Siempre positiva: el signo lo pone el tipo de movimiento.' })
    cantidad: number;

    /*
     * Criterio 3. `@IsDefined` **primero** por `stopAtFirstError` (§5.2): si va después, el campo
     * ausente da el mensaje del validador de tipo en vez del literal que el usuario tiene que leer.
     */
    @IsDefined({ message: MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO })
    /* El largo coincide con la columna, `varchar(300)`: si el DTO admitiera más, el usuario recibiría un 500 (§11.7). */
    @MaxLength(300)
    @ApiProperty({ type: String, maxLength: 300 })
    motivo: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    @ApiPropertyOptional({ type: String, maxLength: 50 })
    documentoReferencia?: string;
}
