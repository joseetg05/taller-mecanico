import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class ActualizarUnidadMedidaDto {
	@IsString()
	@IsNotEmpty()
	@MaxLength(100)
	@SinEtiquetas()
	@ApiProperty({ type: String, maxLength: 100 })
	nombre!: string;

	@IsString()
	@IsNotEmpty()
	@MaxLength(5)
	@SinEtiquetas()
	@ApiProperty({ type: String, maxLength: 5 })
	abreviatura!: string;

	@IsBoolean()
	@ApiProperty({ type: Boolean })
	estado!: boolean;
} 