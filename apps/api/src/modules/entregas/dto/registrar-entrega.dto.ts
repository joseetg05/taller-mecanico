import { IsBoolean, IsDateString, IsDefined, IsInt, IsOptional, IsPositive, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_FALTAN_CONFIRMACIONES } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/** El odómetro más alto que se ha visto; sirve para atajar un dedo de más antes de la base. */
const KILOMETRAJE_MAXIMO = 9999999;

/**
 * Cuerpo de `POST /ordenes/:id/entrega` (#76).
 *
 * Los largos son los de las columnas: `PersonaRecibe` `varchar(150)`, `Observaciones` y
 * `Recomendaciones` `varchar(300)`.
 *
 * **`trabajosConfirmados` no es un dato guardado** (§2.a): no hay columna. Es una condición de la
 * operación —el criterio 3 la exige para poder guardar—, así que viaja como marca igual que el
 * `kilometrajeConfirmado` del #53. La diferencia es que allá la marca **permite continuar** y acá
 * **habilita** la operación.
 */
export class RegistrarEntregaDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @Min(0, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @Max(KILOMETRAJE_MAXIMO)
    kilometrajeSalida: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(150)
    @SinEtiquetas()
    personaRecibe: string;

    /** Del catálogo `EstadosPagos`, que este tiquete siembra: `Pendiente`, `Pagado parcial`, `Pagado`. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    estadoPagoId: number;

    /** Criterio 3: los dos con el mismo literal, porque el criterio los nombra en la misma frase. */
    @IsDefined({ message: MENSAJE_FALTAN_CONFIRMACIONES })
    @IsBoolean({ message: MENSAJE_FALTAN_CONFIRMACIONES })
    aceptacionCliente: boolean;

    @IsDefined({ message: MENSAJE_FALTAN_CONFIRMACIONES })
    @IsBoolean({ message: MENSAJE_FALTAN_CONFIRMACIONES })
    trabajosConfirmados: boolean;

    /** Opcional: con `null` el procedimiento sella `SYSUTCDATETIME()`. */
    @VacioEsAusente()
    @IsOptional()
    @IsDateString()
    fechaHoraEntrega?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    observaciones?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    recomendaciones?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsDateString()
    proximaFechaServicio?: string;
}
