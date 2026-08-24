import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsNumber, IsOptional, IsString, Min, MaxLength, ValidateNested } from 'class-validator';
import { RepuestoDeCotizacionDto, ServicioDeCotizacionDto } from './crear-cotizacion.dto';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const MAXIMO_LINEAS = 50;

/**
 * Cuerpo de `PATCH /cotizaciones/:id` (#61, criterio 1).
 *
 * **Todos los campos son opcionales y `undefined` conserva lo que está.** Las dos listas siguen la
 * misma convención que el #56: `undefined` deja la lista como está y `[]` la vacía. Sin esa
 * distinción, mandar sólo el descuento borraría el detalle.
 *
 * **Sin totales**: los recalcula el procedimiento (criterio 2). La API los rechaza con un 400, igual
 * que en el alta.
 *
 * **Sin estado**: el envío tiene su propio endpoint (criterio 3) y la resolución es del #62. Si el
 * estado se pudiera mandar por acá, las reglas de esos dos tiquetes se evadirían con un `PATCH` — el
 * problema que el #36 resolvió cerrando el `PATCH` general.
 *
 * **Sin `diagnosticoId`**: una cotización no cambia de diagnóstico; eso es otra cotización.
 */
export class ActualizarCotizacionDto {
    @IsOptional()
    @IsDateString()
    @ApiProperty({ type: String, required: false })
    fechaVencimiento?: string;

    /** `''` limpia las condiciones; ausente las conserva. Por eso **no** lleva `VacioEsAusente`. */
    @IsOptional()
    @IsString()
    @MaxLength(500)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: '`\'\'` limpia las condiciones; ausente las conserva. Por eso **no** lleva `VacioEsAusente`.' })
    condiciones?: string;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: false })
    descuentos?: number;

    /** Motivo de la autorización cuando el descuento supera el límite (#134, criterio 3). */
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'Motivo de la autorización cuando el descuento supera el límite configurado.' })
    motivoAutorizacionDescuento?: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => ServicioDeCotizacionDto)
    @ApiProperty({ type: () => ServicioDeCotizacionDto, isArray: true, required: false })
    servicios?: ServicioDeCotizacionDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => RepuestoDeCotizacionDto)
    @ApiProperty({ type: () => RepuestoDeCotizacionDto, isArray: true, required: false })
    repuestos?: RepuestoDeCotizacionDto[];
}
