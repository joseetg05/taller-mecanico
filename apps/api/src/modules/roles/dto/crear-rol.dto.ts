import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CrearRolDto {
    @IsString()
    @IsNotEmpty({ message: 'El nombre es obligatorio.' })
    @MaxLength(60)
    nombre: string;

    @IsString()
    @IsNotEmpty({ message: 'La descripción es obligatoria.' })
    @MaxLength(200)
    descripcion: string;

    /** CSV de permisos: `usuarios/consultar,usuarios/modificar`. */
    @IsString()
    @IsNotEmpty({ message: 'Asigná acceso a al menos un módulo.' })
    @MaxLength(1000)
    pantallas: string;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
