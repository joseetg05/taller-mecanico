import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CORREO_INVALIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';
import { TelefonoValido } from '../../../common/validadores/telefono-valido.decorator';

/**
 * Cuerpo de `PATCH /clientes/:id` (#41, criterio 1). Todos los campos son opcionales: lo
 * que no viaja no se toca, y el procedimiento lo resuelve con parámetros en NULL.
 *
 * **No acepta `activo`.** El estado tiene un solo camino: `PATCH /clientes/:id/estado`,
 * que va por `sp_Clientes_CambiarEstado`. Es la misma decisión que tomó la #36 en roles y
 * por el mismo motivo: con dos caminos hay que repetir cada regla futura en los dos, y el
 * día que alguien agregue un tercero se olvida (trampa 5). El `whitelist` del
 * `ValidationPipe` global hace que mandarlo acá responda 400 en vez de ignorarlo en
 * silencio.
 *
 * **Se declara campo por campo y no con `PartialType(CrearClienteDto)`**, aunque sería más
 * corto, porque los opcionales se comportan distinto en el alta y en la edición: en el
 * alta una cadena vacía es «no lo llenó» y se guarda como NULL; acá es **«bórralo»**, y es
 * la única forma de quitarle el teléfono a un cliente que ya lo tenía. El
 * `@Transform` del alta convertiría ese `''` en `undefined` y el borrado nunca llegaría a
 * la base.
 */
export class ActualizarClienteDto {
    @IsOptional()
    @IsInt()
    @Min(1)
    @ApiProperty({ type: Number, required: false, description: 'ID del tipo de identificación (catálogo).' })
    tipoIdentificacionId?: number;

    /*
     * Los tres obligatorios siguen siendo obligatorios cuando viajan: mandar
     * `{"nombre": ""}` es querer dejar sin nombre a un cliente, no omitir el campo.
     */
    @IsOptional()
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'Los tres obligatorios siguen siendo obligatorios cuando viajan: mandar `{"nombre": ""}` es querer dejar sin nombre a un cliente, no omitir el campo.' })
    identificacion?: string;

    @IsOptional()
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(150)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    nombre?: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    @TelefonoValido()
    @ApiProperty({ type: String, required: false })
    telefono?: string;

    /**
     * `ValidateIf` en vez de `IsOptional` a secas: la cadena vacía es la forma de **borrar**
     * el correo, así que tiene que pasar la validación; cualquier otro texto sí se valida
     * como correo.
     */
    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== '')
    @IsEmail({}, { message: MENSAJE_CORREO_INVALIDO })
    @MaxLength(100)
    @ApiProperty({ type: String, required: false, description: '`ValidateIf` en vez de `IsOptional` a secas: la cadena vacía es la forma de **borrar el correo, así que tiene que pasar la validación; cualquier otro texto sí se valida como correo.' })
    correo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(200)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    direccion?: string;
}