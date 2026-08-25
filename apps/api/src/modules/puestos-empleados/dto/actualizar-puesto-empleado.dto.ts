import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class ActualizarPuestoEmpleadoDto {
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

	@IsBoolean()
	@ApiProperty({ type: Boolean })
	activo!: boolean;
}
