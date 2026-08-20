import { IsBoolean } from 'class-validator';

/** Cuerpo de `PATCH /vehiculos/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoVehiculoDto {
    @IsBoolean()
    activo: boolean;
}
