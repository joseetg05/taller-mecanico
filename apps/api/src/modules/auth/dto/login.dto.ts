import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
    @IsString()
    @IsNotEmpty({ message: 'Ingresá usuario y contraseña.' })
    @ApiProperty({ type: String, required: true })
    usuario: string;

    @IsString()
    @IsNotEmpty({ message: 'Ingresá usuario y contraseña.' })
    @ApiProperty({ type: String, required: true })
    contrasenia: string;
}
