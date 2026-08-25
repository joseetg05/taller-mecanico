import { IsBoolean, IsDefined, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Cuerpo de `POST /servicios/categorias`.
 */
export class CrearCategoriaServicioDto {
    @IsDefined({ message: 'Debe ingresar el nombre de la categoría.' })
    @IsString({ message: 'Debe ingresar el nombre de la categoría.' })
    @MinLength(1, { message: 'Debe ingresar el nombre de la categoría.' })
    @MaxLength(100)
    nombre!: string;

    @IsOptional()
    @IsBoolean()
    estado?: boolean;
}
