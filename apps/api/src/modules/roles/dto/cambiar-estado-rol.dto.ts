import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Cuerpo de `PATCH /roles/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoRolDto {
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: true })
    activo: boolean;
}
