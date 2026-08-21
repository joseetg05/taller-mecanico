import { IsDefined, IsInt, IsNumber, IsPositive, IsString, Max, MaxLength, Min, MinLength, NotEquals } from 'class-validator';
import { MENSAJE_AJUSTE_CERO, MENSAJE_MOTIVO_REQUERIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const CANTIDAD_MAXIMA = 9999999.99;

/**
 * Cuerpo de `POST /inventario/ajustes` (#88).
 *
 * **La cantidad va con signo** —positiva es un ajuste positivo, negativa uno negativo— y **el tipo lo
 * elige el procedimiento**. Si el tipo llegara desde la petición, un «ajuste» podría registrarse como
 * «compra» y la bitácora quedaría diciendo otra cosa.
 *
 * `MaxLength(300)` es el largo real de `MovimientosInventario.Observaciones`: tres tiquetes del bloque
 * anterior pagaron el defecto de un DTO más ancho que su columna.
 */
export class RegistrarAjusteDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    productoId: number;

    @IsDefined()
    @IsInt()
    @IsPositive()
    bodegaId: number;

    @IsDefined({ message: MENSAJE_AJUSTE_CERO })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: MENSAJE_AJUSTE_CERO })
    @NotEquals(0, { message: MENSAJE_AJUSTE_CERO })
    @Min(-CANTIDAD_MAXIMA)
    @Max(CANTIDAD_MAXIMA)
    cantidad: number;

    /** Criterio 1: **siempre**. Y algo más que espacios —el `trim` lo hace el procedimiento también—. */
    @IsDefined({ message: MENSAJE_MOTIVO_REQUERIDO })
    @IsString({ message: MENSAJE_MOTIVO_REQUERIDO })
    @MinLength(1, { message: MENSAJE_MOTIVO_REQUERIDO })
    @MaxLength(300)
    @SinEtiquetas()
    motivo: string;
}

/**
 * Cuerpo de `POST /inventario/danios` (#88, criterio 3).
 *
 * **La cantidad va en positivo**: la baja siempre resta, y el tipo «producto dañado» pone el signo.
 */
export class RegistrarDanioDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    productoId: number;

    @IsDefined()
    @IsInt()
    @IsPositive()
    bodegaId: number;

    @IsDefined()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(CANTIDAD_MAXIMA)
    cantidad: number;

    @IsDefined({ message: MENSAJE_MOTIVO_REQUERIDO })
    @IsString({ message: MENSAJE_MOTIVO_REQUERIDO })
    @MinLength(1, { message: MENSAJE_MOTIVO_REQUERIDO })
    @MaxLength(300)
    @SinEtiquetas()
    motivo: string;
}
