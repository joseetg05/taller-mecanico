import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDefined, IsInt, IsNumber, IsOptional, IsPositive, IsString, Min, ValidateNested } from 'class-validator';

/** Una línea de producto de la factura (#106). El precio **se copia** (criterio 4). */
export class LineaProductoFacturaDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    productoId: number;

    @IsDefined()
    @IsNumber()
    @IsPositive()
    @ApiProperty({ type: Number })
    cantidad: number;

    @IsDefined()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number })
    precioUnitario: number;
}

/** Una línea de servicio de la factura (#106). */
export class LineaServicioFacturaDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    servicioId: number;

    @IsDefined()
    @IsNumber()
    @IsPositive()
    @ApiProperty({ type: Number })
    cantidad: number;

    @IsDefined()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number })
    precioUnitario: number;
}

/**
 * Alta de factura (#106).
 *
 * **Los cuatro orígenes del criterio 1** se expresan con las dos columnas nullable: orden de trabajo,
 * venta directa, servicios independientes (las dos en `null`) o una combinación.
 *
 * **No lleva forma de pago**: `Facturas` no la tiene y la factura nace `Pendiente de pago`, o sea sin
 * pago todavía. La registra el #111.
 */
export class CrearFacturaDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    clienteId: number;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => LineaProductoFacturaDto)
    @ApiPropertyOptional({ type: [LineaProductoFacturaDto] })
    productos?: LineaProductoFacturaDto[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => LineaServicioFacturaDto)
    @ApiPropertyOptional({ type: [LineaServicioFacturaDto] })
    servicios?: LineaServicioFacturaDto[];

    /** Criterio 1: origen «orden de trabajo». */
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    ordenTrabajoId?: number;

    /**
     * Criterio 1: origen «venta directa».
     *
     * Con este campo, `sp_Facturas_Insertar` rechaza si la venta ya tiene factura — la misma
     * comprobación con `UPDLOCK` que usa el #102.
     */
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    ventaId?: number;

    @IsOptional()
    @IsString()
    @ApiPropertyOptional({ type: String, description: 'Instante ISO. La API lo normaliza a UTC (§11.3).' })
    fechaHora?: string;

    /** **Montos**, no porcentajes: la factura los guarda tal cual. */
    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number })
    impuestos?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number, description: 'Sobre el límite de `ConfiguracionesGenerales` exige `ventas/aplicar-descuento`.' })
    descuentos?: number;
}

/** Agregar una línea a una factura **pendiente de pago** (#106, criterio 6). */
export class AgregarProductoFacturaDto extends LineaProductoFacturaDto {}
export class AgregarServicioFacturaDto extends LineaServicioFacturaDto {}
