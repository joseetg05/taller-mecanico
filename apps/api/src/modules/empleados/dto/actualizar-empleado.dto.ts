import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsDefined, IsEmail, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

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

    @IsOptional()
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(50)
    @SinEtiquetas()
    puesto?: string;

    /**
     * Los opcionales aceptan `null` **y** cadena vacía como «borrar»: la pantalla manda lo segundo
     * cuando el usuario limpia el campo, y un cliente de API lo primero.
     */
    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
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

    /** `date` y nullable: para borrarla hace falta `null` explícito, como el año del vehículo (#45). */
    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsDateString()
    fechaContratacion?: string | null;

    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsString()
    @MaxLength(100)
    @SinEtiquetas()
    especialidad?: string | null;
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
}
