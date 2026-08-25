import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class CrearCategoriaProductoDto {
	@IsString()
	@IsNotEmpty()
	@MaxLength(100)
	@SinEtiquetas()
	@ApiProperty({ type: String, maxLength: 100 })
	nombre!: string;

	@IsOptional()
	@IsBoolean()
	@ApiProperty({ type: Boolean, required: false, default: true })
	estado?: boolean;
}