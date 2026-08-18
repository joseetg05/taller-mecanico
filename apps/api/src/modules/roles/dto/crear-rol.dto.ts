import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CrearRolDto {
    @IsString()
    @IsNotEmpty({ message: 'El nombre es obligatorio.' })
    @MaxLength(60)
    nombre: string;

    @IsString()
    @IsNotEmpty({ message: 'La descripción es obligatoria.' })
    @MaxLength(200)
    descripcion: string;

    /**
     * Nombres del catálogo tal cual están en `Permisos.Nombre`:
     * `['usuarios/consultar', 'citas/cancelar']`.
     *
     * El tope de 100 claves acompaña al `VARCHAR(4000)` con el que el SP recibe el
     * CSV: un payload más grande no cabría y se rechaza acá, no en la base.
     */
    @IsArray()
    @ArrayNotEmpty({ message: 'Debe asignar al menos un permiso al rol.' })
    @ArrayMaxSize(100)
    @IsString({ each: true })
    @MaxLength(100, { each: true })
    permisos: string[];

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
