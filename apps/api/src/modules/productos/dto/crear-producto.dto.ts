import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsDecimal, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../../common/mensajes';

/**
 * Cuerpo de `POST /productos` (#82).
 *
 * El precio de compra y el proveedor principal no viven en `Productos`;
 * van en `ProductosXProveedores`. La API los recibe y el SP sincroniza.
 */
export class CrearProductoDto {
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 20 })
    codigoInterno!: string;

    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(30)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 30 })
    codigoBarras!: string;

    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(150)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 150 })
    nombre!: string;

    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 300, required: false })
    descripcion?: string;

    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    marcaProductoId!: number;

    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    categoriaProductoId!: number;

    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    tipoProductoId!: number;

    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    unidadMedidaId!: number;

    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number })
    precioVenta!: number;

    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    impuestoId!: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: false, default: 0 })
    existenciaMinima?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: false })
    existenciaMaxima?: number;

    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    bodegaId!: number;

    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 100 })
    ubicacionBodega!: string;

    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false, default: true })
    estado?: boolean;

    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: false })
    proveedorId?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: false })
    precioCompra?: number;
}
