import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { LARGO_MINIMO_CONTRASENIA, MENSAJE_LARGO_MINIMO_CONTRASENIA } from '../../../common/contrasenia';

/**
 * Cambio de la contraseña propia (issue #28, SEG-03).
 *
 * No lleva `usuarioId`: quién cambia la contraseña sale de la cookie de sesión y nunca
 * del cuerpo (trampa 4). Aceptarlo del cliente dejaría que cualquier usuario
 * autenticado cambiara la contraseña de otro — eso es la #29 y va con permiso.
 *
 * La confirmación es del formulario y se valida en el front (criterio 3): al servidor
 * no le aporta nada recibir dos veces el mismo valor.
 */
export class CambiarContraseniaDto {
    @IsString()
    @IsNotEmpty({ message: 'Ingresá tu contraseña actual.' })
    @ApiProperty({ type: String, required: true })
    contraseniaActual: string;

    @IsString()
    @MinLength(LARGO_MINIMO_CONTRASENIA, { message: MENSAJE_LARGO_MINIMO_CONTRASENIA })
    @ApiProperty({ type: String, required: true })
    contraseniaNueva: string;
}
