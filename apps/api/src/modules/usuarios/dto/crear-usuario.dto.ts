import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsBoolean, IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { LARGO_MINIMO_CONTRASENIA, MENSAJE_LARGO_MINIMO_CONTRASENIA } from '../../../common/contrasenia';
import { MENSAJE_CORREO_INVALIDO } from '../../../common/mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class CrearUsuarioDto {
    @IsString()
    @IsNotEmpty({ message: 'El usuario es obligatorio.' })
    @MaxLength(50)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    usuario: string;

    @IsEmail({}, { message: MENSAJE_CORREO_INVALIDO })
    @MaxLength(100)
    @ApiProperty({ type: String, required: true })
    correo: string;

    /**
     * El mínimo es 8 en todo el proyecto desde la #28: el criterio 3 de ese tiquete lo
     * pide para el cambio propio, y dejar el alta en 6 permitiría que un administrador
     * creara una contraseña que su dueño no puede volver a poner.
     */
    @IsString()
    @MinLength(LARGO_MINIMO_CONTRASENIA, { message: MENSAJE_LARGO_MINIMO_CONTRASENIA })
    @ApiProperty({ type: String, required: true, description: 'El mínimo es 8 en todo el proyecto desde la #28: el criterio 3 de ese tiquete lo pide para el cambio propio, y dejar el alta en 6 permitiría que un administrador creara una contraseña que su dueño no puede volver a poner.' })
    contrasenia: string;

    /**
     * `Usuarios.EmpleadoID` es NOT NULL: no hay usuario sin empleado. El nombre de
     * la persona sale de ahí, porque `Usuarios` no tiene columna de nombre.
     */
    @IsInt({ message: 'Seleccioná un empleado.' })
    @ApiProperty({ type: Number, required: true, description: '`Usuarios.EmpleadoID` es NOT NULL: no hay usuario sin empleado. El nombre de la persona sale de ahí, porque `Usuarios` no tiene columna de nombre.' })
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
    @ApiProperty({ type: Number, isArray: true, required: true, description: 'Uno o varios roles (RF-009). Se escribe con los identificadores y se lee con `roles: [{ id, nombre }]`: la relación vive en `RolesXUsuarios`, no en una columna de rol único. La lista vacía se rechaza acá y también en `sp_RolesXUsuarios_Asignar`.' })
    rolesIds: number[];

    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false })
    activo?: boolean;
}
