import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDefined, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { LARGO_NUM_FACTURA, LARGO_REFERENCIA, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_MODALIDAD_INVALIDA, MODALIDADES } from '../mensajes';

/** Una línea de la compra (#97, criterio 1). El costo **queda congelado** en la línea (§2.c). */
export class LineaDeCompraDto {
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

    /**
     * El costo **de esta compra**. La pantalla lo sugiere desde `ProductosXProveedores`, pero lo que se
     * guarda es este valor: cambiar el precio del proveedor después no mueve compras históricas.
     */
    @IsDefined()
    @IsNumber()
    @Min(0, { message: 'El costo no puede ser negativo.' })
    @ApiProperty({ type: Number })
    costoUnitario: number;
}

/**
 * Alta de compra (#97).
 *
 * **No lleva `formaPagoId` en la cabecera y es correcto**: `Compras` no tiene `FormaPagoID`. La forma
 * de pago vive en `PagosCompras`, uno por abono, que es lo que una compra a crédito necesita (§2.a).
 */
export class CrearCompraDto {
    /* `@IsDefined` primero por `stopAtFirstError` (§5.2): si no, el ausente da el mensaje del tipo. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    proveedorId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsArray()
    @ArrayMinSize(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ValidateNested({ each: true })
    @Type(() => LineaDeCompraDto)
    @ApiProperty({ type: [LineaDeCompraDto] })
    lineas: LineaDeCompraDto[];

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_NUM_FACTURA)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_NUM_FACTURA })
    numFacturaProveedor?: string;

    /** Día del taller (`2026-08-22`) o instante ISO. La API lo normaliza con `aUtc` (§11.3). */
    @IsOptional()
    @IsString()
    @ApiPropertyOptional({ type: String })
    fecha?: string;

    /** **Porcentaje**, no monto: el procedimiento calcula el importe. */
    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number, description: 'Porcentaje de impuesto sobre el subtotal ya descontado.' })
    impuestos?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiPropertyOptional({ type: Number, description: 'Porcentaje de descuento sobre el subtotal.' })
    descuentos?: number;

    /** Criterio 2. **No se guarda**: se deriva del saldo. Acá sólo decide qué pago se crea. */
    @IsOptional()
    @IsIn(MODALIDADES, { message: MENSAJE_MODALIDAD_INVALIDA })
    @ApiPropertyOptional({ enum: MODALIDADES, default: 'credito' })
    modalidad?: (typeof MODALIDADES)[number];

    @IsOptional()
    @IsNumber()
    @IsPositive()
    @ApiPropertyOptional({ type: Number, description: 'Sólo para `parcial`. No puede superar el total.' })
    montoAbonado?: number;

    /** Obligatoria cuando hay pago: `PagosCompras.FormaPagoID` es `NOT NULL`. Del servidor (§11.5). */
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number })
    formaPagoId?: number;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_REFERENCIA)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_REFERENCIA })
    numeroReferencia?: string;
}

/** Agregar una línea a una compra **todavía no confirmada** (#97, criterio 6). */
export class AgregarLineaDto extends LineaDeCompraDto {}
