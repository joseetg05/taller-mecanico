import { IsBoolean } from 'class-validator';

/** Cuerpo de `PATCH /usuarios/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoUsuarioDto {
    @IsBoolean()
    activo: boolean;
}
