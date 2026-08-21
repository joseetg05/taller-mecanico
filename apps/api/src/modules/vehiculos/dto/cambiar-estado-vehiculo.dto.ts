import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Cuerpo de `PATCH /vehiculos/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoVehiculoDto {
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: true })
    activo: boolean;
}
