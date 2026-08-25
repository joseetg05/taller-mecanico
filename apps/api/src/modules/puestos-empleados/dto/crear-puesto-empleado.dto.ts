import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class CrearPuestoEmpleadoDto {
	@IsString()
	@IsNotEmpty()
	@MaxLength(30)
	@SinEtiquetas()
	@ApiProperty({ type: String, maxLength: 30 })
	codigo!: string;

	@IsString()
	@IsNotEmpty()
	@MaxLength(100)
	@SinEtiquetas()
	@ApiProperty({ type: String, maxLength: 100 })
	nombre!: string;

	@IsOptional()
	@IsBoolean()
	@ApiProperty({ type: Boolean, required: false, default: true })
	activo?: boolean;
}
