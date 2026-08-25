import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class CambiarEstadoUnidadMedidaDto {
	@IsBoolean()
	@ApiProperty({ type: Boolean })
	estado!: boolean;
}