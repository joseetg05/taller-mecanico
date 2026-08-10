import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
    @IsString()
    @IsNotEmpty({ message: 'Ingresá usuario y contraseña.' })
    usuario: string;

    @IsString()
    @IsNotEmpty({ message: 'Ingresá usuario y contraseña.' })
    contrasenia: string;
}
