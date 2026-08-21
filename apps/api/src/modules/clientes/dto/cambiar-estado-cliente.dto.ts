import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Cuerpo de `PATCH /clientes/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoClienteDto {
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: true })
    activo: boolean;
}
