import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsDefined, IsInt, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/** El mismo tope que el diagnóstico: cincuenta líneas es una cotización, no un inventario. */
const MAXIMO_LINEAS = 50;

/**
 * Una línea de mano de obra (criterio 1).
 *
 * **El precio viaja en el cuerpo.** Es lo contrario a lo que hizo el diagnóstico (#55), donde el
 * precio se leía del catálogo en cada lectura, y es a propósito: **acá es donde el precio se
 * congela.** La pantalla manda el que vio en la precarga, el procedimiento lo guarda tal cual y
 * desde entonces el catálogo puede cambiar sin mover esta cotización.
 *
 * `costoManoObra` es el **total** de la línea, no el precio por hora: así se llama la columna de
 * `ServiciosXCotizaciones` y así lo suma el subtotal.
 */
export class ServicioDeCotizacionDto {
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    servicioId: number;

    @IsNumber()
    @Min(0)
    @Max(9999)
    @ApiProperty({ type: Number, required: true })
    horasManoObra: number;

    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: true })
    costoManoObra: number;
}

/** Una línea de repuesto (criterio 1). `precioUnitario` congelado, igual que la mano de obra. */
export class RepuestoDeCotizacionDto {
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    productoId: number;

    /** `decimal` en la tabla: hay repuestos que se miden en litros. */
    @IsNumber()
    @Min(0.01)
    @Max(100000)
    @ApiProperty({ type: Number, required: true, description: '`decimal` en la tabla: hay repuestos que se miden en litros.' })
    cantidad: number;

    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: true })
    precioUnitario: number;
}

/**
 * Cuerpo de `POST /cotizaciones` (#60).
 *
 * **No lleva subtotal, impuestos ni total**: los calcula `sp_Cotizaciones_Recalcular` a partir de
 * las líneas (criterio 2). Si vinieran del cuerpo, cualquiera podría mandar un total que no
 * corresponde a su detalle — y este documento es el que el cliente firma.
 *
 * **Tampoco lleva `estadoCotizacionId`**: nace en `'Pendiente'`, lo fija el procedimiento. El #61 la
 * envía y el #62 la resuelve.
 *
 * **Ni `clienteId` ni `vehiculoId`**: salen del diagnóstico. Aceptarlos permitiría cotizarle a un
 * cliente el vehículo de otro.
 */
export class CrearCotizacionDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    diagnosticoId: number;

    /** Si no viene, el procedimiento pone quince días (ver su comentario). */
    @IsOptional()
    @IsDateString()
    @ApiProperty({ type: String, required: false, description: 'Si no viene, el procedimiento pone quince días (ver su comentario).' })
    fechaVencimiento?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(500)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    condiciones?: string;

    /**
     * El descuento del criterio 3, en **monto**, no en porcentaje: así es la columna
     * (`Cotizaciones.Descuentos` es `decimal`). El límite configurado sí es un porcentaje, y el
     * procedimiento hace la comparación.
     */
    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: false, description: 'El descuento del criterio 3, en **monto**, no en porcentaje: así es la columna (`Cotizaciones.Descuentos` es `decimal`). El límite configurado sí es un porcentaje, y el procedimiento hace la comparación.' })
    descuentos?: number;

    /**
     * Motivo de la autorización cuando el descuento supera el límite configurado (#134,
     * criterio 3). No es obligatorio a nivel de DTO —el límite lo valida el procedimiento con
     * el 50905 sin importar si viene o no— pero si el descuento resulta autorizado y este
     * campo llega vacío, la bitácora lo deja anotado como "sin indicar".
     */
    @VacioEsAusente()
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
