import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/**
 * Cuerpo de `PATCH /productos/:id/estado` (#82).
 */
export class CambiarEstadoProductoDto {
    @IsBoolean()
    @ApiProperty({ type: Boolean })
    estado!: boolean;
}
