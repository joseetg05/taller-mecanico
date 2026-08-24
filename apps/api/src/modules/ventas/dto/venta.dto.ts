import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDefined, IsInt, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { MENSAJE_SIN_PRODUCTOS } from '../mensajes';

/**
 * Una línea de la venta (#101, criterio 1).
 *
 * **`descuentos` es un monto, no un porcentaje**, y va por línea: `DetallesVentas.Descuentos` existe
 * —al contrario de las líneas de orden, donde fue la petición 7 descartada—.
 */
export class LineaDeVentaDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    productoId: number;

    @IsDefined()
    @IsNumber()
    @IsPositive({ message: 'La cantidad debe ser mayor que cero.' })
    @ApiProperty({ type: Number })
    cantidad: number;

    /** Criterio 5: **el precio se conserva** en la línea. Copiar, no referenciar. */
    @IsDefined()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number })
    precioUnitario: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number, description: 'Monto de descuento de la línea. No puede superar su importe.' })
    descuentos?: number;
}

export class CrearVentaDto {
    @IsDefined({ message: MENSAJE_SIN_PRODUCTOS })
    @IsArray()
    @ArrayMinSize(1, { message: MENSAJE_SIN_PRODUCTOS })
    @ValidateNested({ each: true })
    @Type(() => LineaDeVentaDto)
    @ApiProperty({ type: [LineaDeVentaDto] })
    lineas: LineaDeVentaDto[];

    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    empleadoVendedorId: number;

    /** Del catálogo del servidor (§11.5): los ids del front no son los de la base. */
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    formaPagoId: number;

    /**
     * §2.a — **opcional a propósito.** `Ventas.ClienteID` es `NOT NULL`, así que omitirlo usa el
     * cliente genérico «Cliente de contado», que es como se representa la venta de mostrador.
     */
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number, description: 'Omitido, la venta queda a nombre del cliente genérico de contado.' })
    clienteId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    ordenTrabajoId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    empleadoCajeroId?: number;

    @IsOptional()
    @IsString()
    @ApiPropertyOptional({ type: String, description: 'Instante ISO. La API lo normaliza a UTC (§11.3).' })
    fechaHora?: string;

    /** **Porcentaje.** Omitido, se usa `ConfiguracionesGenerales.PorcentajeImpuestoDefault`. */
    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number })
    impuestos?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number, description: 'Bodega de salida. Omitida, cada producto sale de la suya.' })
    bodegaId?: number;

    /**
     * #93 — el motivo de la excepción, obligatorio **sólo si la venta deja alguna existencia bajo
     * cero** y el usuario tiene `inventario/autorizar-negativo`.
     *
     * No se puede exigir acá: en la venta normal no aplica.
     */
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiPropertyOptional({ type: String, maxLength: 300 })
    motivoAutorizacion?: string;

    /**
     * #134, TRV-02, criterio 3 — el motivo de autorizar un descuento sobre el límite. Distinto
     * de `motivoAutorizacion` (#93, existencia negativa): son dos excepciones separadas y pueden
     * darse las dos juntas en la misma venta.
     */
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiPropertyOptional({ type: String, maxLength: 300 })
    motivoAutorizacionDescuento?: string;
}

/** Agregar una línea a una venta ya confirmada (#101, criterio 6). Descuenta inventario. */
export class AgregarLineaVentaDto extends LineaDeVentaDto {
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    bodegaId?: number;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    @ApiPropertyOptional({ type: String, maxLength: 300 })
    motivoAutorizacion?: string;
}
