import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class CambiarEstadoPuestoEmpleadoDto {
	@IsBoolean()
	@ApiProperty({ type: Boolean })
	estado!: boolean;
}
