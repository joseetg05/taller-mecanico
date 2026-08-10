import { IsBoolean, IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CrearUsuarioDto {
    @IsString()
    @IsNotEmpty({ message: 'El usuario es obligatorio.' })
    @MaxLength(60)
    usuario: string;

    @IsString()
    @IsNotEmpty({ message: 'El nombre es obligatorio.' })
    @MaxLength(120)
    nombre: string;

    @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
    @MaxLength(160)
    correo: string;

    @IsString()
    @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres.' })
    contrasenia: string;

    @IsInt({ message: 'Seleccioná un rol.' })
    rolId: number;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
