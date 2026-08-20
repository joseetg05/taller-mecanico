import { IsDateString, IsInt, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { DURACION_MAXIMA } from './crear-cita.dto';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `PATCH /citas/:id` (#50, criterio 6). Todos los campos opcionales: lo que no
 * viaja no se toca.
 *
 * **No acepta `estadoCitaId`.** El estado tiene un solo camino, `PATCH /citas/:id/estado`,
 * que es el que valida la transición. Con dos caminos habría que repetir la máquina de
 * estados en los dos — y ausente del DTO, el `whitelist` responde 400.
 *
 * **Tampoco `codigo`**: lo generó el procedimiento y no se reescribe.
 */
export class ActualizarCitaDto {
    @IsOptional()
    @IsInt()
    @IsPositive()
    clienteId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    vehiculoId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    servicioId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    empleadoAsignadoId?: number;

    /** Mover la fecha por acá revalida la disponibilidad del mecánico (criterio 2). */
    @IsOptional()
    @IsDateString()
    fechaHora?: string;

    @IsOptional()
    @IsInt()
    @Min(5)
    @Max(DURACION_MAXIMA)
    duracionEstimadaMin?: number;

    /** `''` la limpia; ausente la conserva. */
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    observaciones?: string;
}
