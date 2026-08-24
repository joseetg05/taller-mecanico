import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_CODIGO_REQUERIDO, MENSAJE_TIPO_IDENTIFICACION_REQUERIDA } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class CrearTipoIdentificacionDto {
    @IsString()
    @IsNotEmpty({message: MENSAJE_CODIGO_REQUERIDO})
    @MaxLength(30)
    @SinEtiquetas()
    codigo!: string;

    @IsString()
    @IsNotEmpty({message: MENSAJE_TIPO_IDENTIFICACION_REQUERIDA})
    @MaxLength(100)
    @SinEtiquetas()
    nombre!: string;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}