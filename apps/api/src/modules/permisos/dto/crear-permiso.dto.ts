import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../../common/mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Mensaje único para los campos obligatorios: es el que pide el criterio de aceptación.
 *
 * El orden de los decoradores importa: `class-validator` los evalúa de abajo hacia
 * arriba y el pipe corta en el primer error, así que `IsNotEmpty` va último para que
 * un campo vacío no responda con el error de longitud.
 */
// El literal compartido (#40): no se vuelve a redactar en cada módulo.
const OBLIGATORIO = MENSAJE_CAMPOS_OBLIGATORIOS;

export class CrearPermisoDto {
    @MaxLength(100)
    @IsString({ message: OBLIGATORIO })
    @IsNotEmpty({ message: OBLIGATORIO })
    @SinEtiquetas()
    nombre: string;

    @IsOptional()
    @MaxLength(200)
    @IsString()
    @SinEtiquetas()
    descripcion?: string;

    @MaxLength(100)
    @IsString({ message: OBLIGATORIO })
    @IsNotEmpty({ message: OBLIGATORIO })
    @SinEtiquetas()
    modulo: string;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
