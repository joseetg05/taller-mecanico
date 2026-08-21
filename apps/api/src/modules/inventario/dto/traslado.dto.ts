import { IsDefined, IsInt, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { MENSAJE_CANTIDAD_TRASLADO_INVALIDA } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

const CANTIDAD_MAXIMA = 9999999.99;

/**
 * Cuerpo de `POST /inventario/traslados` (#89).
 *
 * **Sin marca de «permitir negativo»**, y no por olvido: un traslado que deja el origen en negativo no
 * tiene sentido de negocio —si el material no estaba, no se movió—. A diferencia del #87 y del #88, acá
 * **no hay autorización que salte la validación**.
 *
 * El criterio 2 —origen distinto de destino— se valida acá **y** en el procedimiento: es una comparación
 * de dos enteros y no hay excusa para que la API la acepte.
 */
export class RegistrarTrasladoDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    productoId: number;

    @IsDefined()
    @IsInt()
    @IsPositive()
    bodegaOrigenId: number;

    @IsDefined()
    @IsInt()
    @IsPositive()
    bodegaDestinoId: number;

    @IsDefined({ message: MENSAJE_CANTIDAD_TRASLADO_INVALIDA })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: MENSAJE_CANTIDAD_TRASLADO_INVALIDA })
    @Min(0.01, { message: MENSAJE_CANTIDAD_TRASLADO_INVALIDA })
    @Max(CANTIDAD_MAXIMA)
    cantidad: number;

    /**
     * Opcional: el procedimiento le agrega adelante «Traslado a …» y «Traslado desde …», que es lo único
     * que distingue las dos filas del par en la lista (§2.c).
     *
     * El tope es 300 —el largo de la columna— y el procedimiento recorta el texto compuesto para no
     * pasarse.
     */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(200)
    @SinEtiquetas()
    observaciones?: string;
}
