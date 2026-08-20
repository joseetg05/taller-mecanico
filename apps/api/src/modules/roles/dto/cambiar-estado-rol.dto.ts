import { IsBoolean } from 'class-validator';

/** Cuerpo de `PATCH /roles/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoRolDto {
    @IsBoolean()
    activo: boolean;
}
