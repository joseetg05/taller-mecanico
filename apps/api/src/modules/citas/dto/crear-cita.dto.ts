import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsDefined, IsInt, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * La duración por omisión, en minutos. No es un dato de la tabla —`DuracionEstimadaMin` admite
 * NULL— sino la decisión de §2.d del #49: **la API la exige** aunque la columna la deje pasar,
 * porque el #51 la necesita para calcular solapamientos y con `NULL` no puede validar nada.
 *
 * El diálogo la propone y el usuario la cambia; lo que no puede es dejarla vacía.
 */
export const DURACION_POR_OMISION = 60;

/** Media jornada. Una cita más larga que esto es un error de tipeo, no un turno. */
export const DURACION_MAXIMA = 480;

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Cuerpo de `POST /citas` (#49).
 *
 * **`estadoCitaId` no está**: el criterio 4 dice que la cita nace en `'Programada'`, así que
 * dejarlo elegir sería un segundo camino para algo que el criterio fija. El #50 es el que lo
 * cambia, por su propio endpoint.
 *
 * **`codigo` tampoco**: lo genera el procedimiento (RF-074).
 *
 * Los cuatro obligatorios del criterio 3 llevan el literal del criterio y no el texto por
 * omisión de class-validator — la lección del #44.
 */
export class CrearCitaDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    clienteId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    vehiculoId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    servicioId: number;

    /**
     * «Mecánico o área asignada» (criterio 1). El criterio 3 no lo nombra entre los
     * obligatorios, pero `EmpleadoAsignadoID` es `NOT NULL` en la tabla: sin él el INSERT
     * falla igual, con un error crudo del motor en vez del literal. Es el mismo caso que los
     * tres catálogos del #44.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true, description: '«Mecánico o área asignada» (criterio 1). El criterio 3 no lo nombra entre los obligatorios, pero `EmpleadoAsignadoID` es `NOT NULL` en la tabla: sin él el INSERT falla igual, con un error crudo del motor en vez del literal. Es el mismo caso que los tres catálogos del #44.' })
    empleadoAsignadoId: number;

    /**
     * ISO 8601. Llega como cadena y va al procedimiento como cadena: el driver la convierte a
     * `datetime2` y la conexión tiene `useUTC: true`, que es el único punto de conversión del
     * proyecto desde el #31.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsDateString({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: String, required: true, description: 'ISO 8601. Llega como cadena y va al procedimiento como cadena: el driver la convierte a `datetime2` y la conexión tiene `useUTC: true`, que es el único punto de conversión del proyecto desde el #31.' })
    fechaHora: string;

    /** Obligatoria por decisión, no por la columna. Ver `DURACION_POR_OMISION`. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt()
    @Min(5)
    @Max(DURACION_MAXIMA)
    @ApiProperty({ type: Number, required: true, description: 'Obligatoria por decisión, no por la columna. Ver `DURACION_POR_OMISION`.' })
    duracionEstimadaMin: number;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    observaciones?: string;
}
