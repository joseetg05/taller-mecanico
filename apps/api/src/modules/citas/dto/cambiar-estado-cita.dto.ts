import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `PATCH /citas/:id/estado` (#50).
 *
 * Los dos campos extra son condicionales y **el procedimiento es el que los exige**, no el
 * DTO: `fechaHora` al reprogramar (criterio 2) y `motivo` al cancelar (criterio 3). Acá son
 * opcionales porque el DTO no sabe a qué estado se está pasando —eso depende de qué estado
 * tiene la cita ahora—, y duplicar esa lógica en dos lugares es cómo se desincroniza.
 */
export class CambiarEstadoCitaDto {
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: true })
    estadoCitaId: number;

    /**
     * La nueva fecha y hora. **Obligatoria al reprogramar**: reprogramar sin fecha nueva no es
     * reprogramar, y el procedimiento lo rechaza. En los otros estados se ignora.
     */
    @IsOptional()
    @IsDateString()
    @ApiProperty({ type: String, required: false, description: 'La nueva fecha y hora. **Obligatoria al reprogramar**: reprogramar sin fecha nueva no es reprogramar, y el procedimiento lo rechaza. En los otros estados se ignora.' })
    fechaHora?: string;

    /**
     * El motivo. **Obligatorio al cancelar** (criterio 3).
     *
     * `MinLength(3)` porque un motivo de un carácter es no dar motivo: el criterio pide
     * *solicitar* el motivo, y aceptar `'x'` sería cumplirlo de mentira.
     *
     * Se anexa a `Observaciones` —`Citas` no tiene columna de motivo— y el evento va a
     * `Bitacoras`. Ver §2.b del documento del #50.
     */
    @IsOptional()
    @IsString()
    @MinLength(3)
    @MaxLength(200)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'El motivo. **Obligatorio al cancelar** (criterio 3). `MinLength(3)` porque un motivo de un carácter es no dar motivo: el criterio pide *solicitar* el motivo, y aceptar `\'x\'` sería cumplirlo de mentira. Se anexa a `Observaciones` —`Citas` no tiene columna de motivo— y el evento va a `Bitacoras`. Ver §2.b del documento del #50.' })
    motivo?: string;
}
