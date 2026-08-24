import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class ActualizarTipoIdentificacionDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(30)
    @SinEtiquetas()
    codigo!: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    @SinEtiquetas()
    nombre!: string;

    @IsBoolean()
    activo!: boolean;
}