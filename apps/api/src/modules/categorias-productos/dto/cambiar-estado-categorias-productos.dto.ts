import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class CambiarEstadoCategoriaProductoDto {
	@IsBoolean()
	@ApiProperty({ type: Boolean })
	estado!: boolean;
}