import { IsDefined, IsInt, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { Transform } from 'class-transformer';
import { MENSAJE_CANTIDAD_INVALIDA } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/** `Cantidad decimal(9,2)`: siete enteros y dos decimales. Un DTO más ancho daría un 500. */
const CANTIDAD_MAXIMA = 9999999.99;

/**
 * Cuerpo de `POST /inventario/movimientos` (#87).
 *
 * **La cantidad es siempre positiva** (§2.e): el signo lo pone el tipo. Si se aceptara negativa, un
 * «ajuste positivo» de `-5` sería una salida sin rastro de que lo fue.
 *
 * **Sin marca de «permitir negativo»** a propósito (§2.c): la autorización del criterio 4 la resuelve el
 * servidor con los permisos de la sesión. Una bandera que manda el cliente no autoriza nada, y si el DTO
 * la declarara, alguien la pasaría al procedimiento sin comprobar.
 */
export class RegistrarMovimientoDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    productoId: number;

    @IsDefined()
    @IsInt()
    @IsPositive()
    bodegaId: number;

    /** Del catálogo del servidor: **los ids son el signo** (§2.a), así que no se inventan en el front. */
    @IsDefined()
    @IsInt()
    @IsPositive()
    tipoMovimientoId: number;

    @IsDefined({ message: MENSAJE_CANTIDAD_INVALIDA })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: MENSAJE_CANTIDAD_INVALIDA })
    @Min(0.01, { message: MENSAJE_CANTIDAD_INVALIDA })
    @Max(CANTIDAD_MAXIMA)
    cantidad: number;

    /** `varchar(50)`: alcanza para un `ORD-2026-0001` o un número de factura. */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(50)
    @SinEtiquetas()
    documentoReferencia?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    observaciones?: string;
}
