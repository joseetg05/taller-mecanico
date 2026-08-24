import { IsBoolean } from 'class-validator';

export class CambiarEstadoTipoIdentificacionDto {
    @IsBoolean()
    activo!: boolean;
}