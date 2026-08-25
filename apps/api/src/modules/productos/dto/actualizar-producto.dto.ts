import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min } from 'class-validator';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `PATCH /productos/:id` (#82).
 *
 * Todos los campos son obligatorios en la actualización (reemplazo completo del registro).
 * El proveedor principal y precio de compra se sincronizan en `ProductosXProveedores`.
 */
export class ActualizarProductoDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(20)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 20 })
    codigoInterno!: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(30)
    @SinEtiquetas()
    @ApiProperty({ type: String, maxLength: 30 })
    codigoBarras!: string;

    @IsString()
    @IsNotEmpty()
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

    @IsBoolean()
    @ApiProperty({ type: Boolean })
    estado!: boolean;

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
