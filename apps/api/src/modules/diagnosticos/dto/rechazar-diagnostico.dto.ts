import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, IsString, MaxLength, MinLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `POST /diagnosticos/:id/rechazar` (#58, criterios 1 y 2).
 *
 * **El motivo es obligatorio**, no opcional: el criterio 1 pide pedirlo «antes de continuar» y el
 * criterio 2 pide guardarlo. Un rechazo sin motivo no explica nada, y el motivo es justamente lo
 * único que este endpoint agrega sobre un cambio de estado.
 *
 * `MinLength(5)` y no `IsNotEmpty`: un motivo de un carácter es no dar motivo. Es más exigente que
 * el del #50 —que pedía 3— porque acá el motivo es el registro de una decisión del cliente, y va a
 * quedar en la bitácora como la única explicación de por qué el trabajo no se hizo.
 */
/** El mismo texto que lanza `sp_Diagnosticos_RegistrarRechazo` cuando el motivo no viene. */
const MOTIVO_REQUERIDO = 'Debe indicar el motivo del rechazo del cliente.';

export class RechazarDiagnosticoDto {
    /*
     * `IsDefined` con su propio mensaje, y **antes** de los demás: con `stopAtFirstError` el pipe
     * informa el primer validador que falle, y sin esto un cuerpo vacío respondía
     * `'motivo must be shorter than or equal to 500 characters'` — cierto pero incomprensible.
     */
    @IsDefined({ message: MOTIVO_REQUERIDO })
    @IsString({ message: MOTIVO_REQUERIDO })
    @MinLength(5, { message: `${MOTIVO_REQUERIDO} Debe tener al menos 5 caracteres.` })
    @MaxLength(500)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true, description: '`IsDefined` con su propio mensaje, y **antes** de los demás: con `stopAtFirstError` el pipe informa el primer validador que falle, y sin esto un cuerpo vacío respondía `\'motivo must be shorter than or equal to 500 characters\'` — cierto pero incomprensible.' })
    motivo: string;
}
