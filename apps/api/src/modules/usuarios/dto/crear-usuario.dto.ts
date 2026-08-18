import { IsBoolean, IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CrearUsuarioDto {
    @IsString()
    @IsNotEmpty({ message: 'El usuario es obligatorio.' })
    @MaxLength(50)
    usuario: string;

    @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
    @MaxLength(100)
    correo: string;

    @IsString()
    @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres.' })
    contrasenia: string;

    /**
     * `Usuarios.EmpleadoID` es NOT NULL: no hay usuario sin empleado. El nombre de
     * la persona sale de ahí, porque `Usuarios` no tiene columna de nombre.
     */
    @IsInt({ message: 'Seleccioná un empleado.' })
    empleadoId: number;

    @IsInt({ message: 'Seleccioná un rol.' })
    rolId: number;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
