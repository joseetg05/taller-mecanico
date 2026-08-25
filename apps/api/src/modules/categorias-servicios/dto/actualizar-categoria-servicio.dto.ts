import { IsBoolean, IsDefined, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Cuerpo de `PATCH /servicios/categorias/:id`.
 *
 * PATCH parcial: campos opcionales. NULL o ausente = no tocar.
 */
export class ActualizarCategoriaServicioDto {
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    nombre?: string;

    @IsOptional()
    @IsBoolean()
    estado?: boolean;
}
