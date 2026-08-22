import { Transform } from 'class-transformer';
import { IsDateString, IsDefined, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min } from 'class-validator';
import { ESTADOS_DE_ACTIVIDAD, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_ESTADO_ACTIVIDAD_INVALIDO, MENSAJE_HORAS_INVALIDAS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Cuerpo de `POST /ordenes/:id/actividad` (#69).
 *
 * **Los largos son los de las columnas**, no números redondos: `ActividadRealizada` es `varchar(200)`,
 * `Observaciones` `varchar(300)` y `EstadoActividad` `varchar(20)`. Un DTO más ancho que la columna
 * convierte un mensaje de validación en un 500 —el defecto que el #53 pagó tres veces—.
 *
 * **`empleadoId` viaja en el cuerpo** aunque el mecánico sólo pueda mandar el suyo: el supervisor
 * registra el de otro (§2.c), y el procedimiento es el que decide si la combinación es legítima.
 */
export class RegistrarActividadDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    empleadoId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(200)
    @SinEtiquetas()
    actividadRealizada: string;

    @VacioEsAusente()
    @IsOptional()
    @IsDateString()
    fechaInicio?: string;

    /**
     * Nullable a propósito: **una actividad empezada y sin cerrar es un caso normal**, y exigir la
     * fecha de fin obligaría a inventarla. La comparación del criterio 2 sólo corre cuando vienen las
     * dos.
     */
    @VacioEsAusente()
    @IsOptional()
    @IsDateString()
    fechaFin?: string;

    /** Criterio 3: el `@Min` lleva el literal del criterio, porque es el mensaje que el usuario ve. */
    @IsDefined({ message: MENSAJE_HORAS_INVALIDAS })
    @IsNumber({}, { message: MENSAJE_HORAS_INVALIDAS })
    @Min(0.01, { message: MENSAJE_HORAS_INVALIDAS })
    horasTrabajadas: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsNumber({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @Min(0)
    costoHora: number;

    /** §2.d: la lista vive en `mensajes.ts` y se valida en los dos lados. */
    @VacioEsAusente()
    @IsOptional()
    @IsIn(ESTADOS_DE_ACTIVIDAD as unknown as string[], { message: MENSAJE_ESTADO_ACTIVIDAD_INVALIDO })
    estadoActividad?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    observaciones?: string;
}
