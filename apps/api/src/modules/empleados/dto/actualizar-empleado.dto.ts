import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsDefined, IsEmail, IsIn, IsInt, IsOptional, IsPositive, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_MOTIVO_LARGO, MENSAJE_SITUACION_INVALIDA, SITUACIONES_LABORALES } from '../mensajes';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';
import { TelefonoValido } from '../../../common/validadores/telefono-valido.decorator';

/**
 * Cuerpo de `PATCH /empleados/:id` (#74).
 *
 * **Parcial: lo que no viaja no se toca.** Y `null` explícito **borra** el opcional que lo admite —el
 * servicio lo traduce a un interruptor de limpieza, porque en el procedimiento `NULL` ya significa «no
 * vino» y no puede significar también «borralo»—.
 *
 * **No declara `estadoLaboral` a propósito** (§4 del #74): el estado tiene **un solo camino**, el
 * endpoint `PATCH /empleados/:id/estado-laboral`. Con `forbidNonWhitelisted`, mandarlo acá responde
 * `400 property estadoLaboral should not exist` en vez de colarse por una segunda puerta.
 */
export class ActualizarEmpleadoDto {
    /** Los obligatorios **no se pueden vaciar**: si vienen, tienen que traer algo. */
    @IsOptional()
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    identificacion?: string;

    @IsOptional()
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(150)
    @SinEtiquetas()
    nombre?: string;

    /** FK contra `PuestosEmpleados`, obligatoria si viaja. */
    @IsOptional()
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    puestoEmpleadoId?: number;

    /** FK contra `TiposIdentificaciones` (#198), obligatoria si viaja. */
    @IsOptional()
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    tipoIdentificacionId?: number;

    /**
     * Los opcionales aceptan `null` **y** cadena vacía como «borrar»: la pantalla manda lo segundo
     * cuando el usuario limpia el campo, y un cliente de API lo primero.
     */
    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    @TelefonoValido()
    telefono?: string | null;

    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
    @MaxLength(100)
    correo?: string | null;

    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsString()
    @MaxLength(200)
    @SinEtiquetas()
    direccion?: string | null;

    /**
     * NOT NULL en el esquema oficial: a diferencia de los opcionales de arriba, no admite `null` ni
     * `''` para «borrar» — es obligatoria igual que `identificacion`, `nombre` y `puestoEmpleadoId`.
     */
    @IsOptional()
    @IsDateString({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    fechaContratacion?: string;

}

/**
 * Cuerpo de `PATCH /empleados/:id/estado-laboral` (#74, criterio 2).
 *
 * **`boolean` y no un enum de tres valores** (§2.a): `EstadoLaboral` es un `bit`. El día que la columna
 * sea `TINYINT` con su catálogo, este campo se ensancha; hasta entonces el sistema **no promete**
 * distinguir «Suspendido».
 */
export class CambiarEstadoLaboralDto {
    @Transform(({ value }) => (value === 1 || value === '1' ? true : value === 0 || value === '0' ? false : value))
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsBoolean({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    activo: boolean;

    /**
     * **La situación real, que la columna no distingue** (decisión de la ronda de dudas).
     *
     * `EstadoLaboral` es un `bit`, así que «Inactivo» y «Suspendido» se guardan igual. En vez de pedir
     * la columna, la distinción viaja acá y queda **en la bitácora**: es lo único que después permite
     * separar a quien se fue de quien está suspendido.
     */
    @IsOptional()
    @IsIn(SITUACIONES_LABORALES, { message: MENSAJE_SITUACION_INVALIDA })
    @ApiPropertyOptional({ enum: SITUACIONES_LABORALES, description: 'Sólo al desactivar. La columna no la distingue: queda en la bitácora.' })
    situacion?: string;

    /**
     * El motivo, **obligatorio al desactivar**.
     *
     * Sin esto, desactivar a alguien no dejaba ninguna explicación: ni la columna ni la bitácora decían
     * por qué, y el criterio 2 del #74 pide poder distinguir la suspensión de la baja.
     */
    @IsOptional()
    @IsString()
    @MaxLength(300, { message: MENSAJE_MOTIVO_LARGO })
    @ApiPropertyOptional({ type: String, maxLength: 300, description: 'Obligatorio al desactivar: es lo que explica la baja o la suspensión.' })
    motivo?: string;
}
