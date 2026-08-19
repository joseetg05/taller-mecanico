import { ArrayNotEmpty, IsArray, IsBoolean, IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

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

    /**
     * Uno o varios roles (RF-009). Se escribe con los identificadores y se lee con
     * `roles: [{ id, nombre }]`: la relación vive en `RolesXUsuarios`, no en una
     * columna de rol único.
     *
     * La lista vacía se rechaza acá y también en `sp_RolesXUsuarios_Asignar`.
     */
    @IsArray()
    @ArrayNotEmpty({ message: 'Debe asignar al menos un rol al usuario.' })
    @IsInt({ each: true, message: 'Seleccioná al menos un rol.' })
    rolesIds: number[];

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
