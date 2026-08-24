import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsDefined, IsIn, IsInt, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_PRIORIDAD_INVALIDA, PRIORIDADES } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

const MAXIMO_LINEAS = 50;

/**
 * Una línea de mano de obra de la orden.
 *
 * **`Cantidad` y `PrecioUnitario`**, no «horas» y «costo»: así se llaman las columnas de
 * `ServiciosXOrdenesTrabajo`, y esa diferencia con `ServiciosXCotizaciones` —que guarda
 * `HorasManoObra` y `CostoManoObra`— es la que obliga al #63 a mapear en vez de copiar.
 */
export class ServicioDeOrdenDto {
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: true })
    servicioId: number;

    @IsNumber()
    @Min(0.01)
    @Max(100000)
    @ApiProperty({ type: Number, required: true })
    cantidad: number;

    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: true })
    precioUnitario: number;
}

export class RepuestoDeOrdenDto {
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: true })
    productoId: number;

    @IsNumber()
    @Min(0.01)
    @Max(100000)
    @ApiProperty({ type: Number, required: true })
    cantidad: number;

    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: true })
    precioUnitario: number;
}

/**
 * Cuerpo de `POST /ordenes` (#65).
 *
 * **Sin `clienteId`**: se deriva del vehículo (§2.c). Pedirlo permitiría registrar una orden cuyo
 * cliente no es el dueño del carro, y el criterio 3 no lo lista entre los obligatorios.
 *
 * **Sin `estadoOrdenId`**: nace en `'Registrada'` (criterio 4), lo fija el procedimiento.
 *
 * **Sin código**: el consecutivo se genera adentro.
 */
export class CrearOrdenDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    vehiculoId: number;

    /**
     * Criterio 3: obligatoria. **La base la admite nula** (§2.c), así que la regla es de aplicación y
     * se valida en los dos lados — acá con el literal del criterio, y en el procedimiento porque un
     * `curl` no pasa por acá.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsDateString({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: String, required: true, description: 'Criterio 3: obligatoria. **La base la admite nula** (§2.c), así que la regla es de aplicación y se valida en los dos lados — acá con el literal del criterio, y en el procedimiento porque un `curl` no pasa por acá.' })
    fechaEstimadaEntrega: string;

    /**
     * §2.f. El CHECK de la columna rebotaría con un error de base en vez del mensaje del criterio 5,
     * así que los tres valores exactos se validan acá.
     */
    @IsDefined({ message: MENSAJE_PRIORIDAD_INVALIDA })
    @IsIn(PRIORIDADES as unknown as string[], { message: MENSAJE_PRIORIDAD_INVALIDA })
    @ApiProperty({ enum: PRIORIDADES, required: true, description: '§2.f. El CHECK de la columna rebotaría con un error de base en vez del mensaje del criterio 5, así que los tres valores exactos se validan acá.' })
    prioridad: string;

    /**
     * **Opcional por diseño** (§2.a), aunque hoy el procedimiento la exija porque la columna es
     * `NOT NULL`. El día que la base admita nulos, este DTO no cambia.
     */
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: false, description: '**Opcional por diseño** (§2.a), aunque hoy el procedimiento la exija porque la columna es `NOT NULL`. El día que la base admita nulos, este DTO no cambia.' })
    cotizacionId?: number;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    observaciones?: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => ServicioDeOrdenDto)
    @ApiProperty({ type: () => ServicioDeOrdenDto, isArray: true, required: false })
    servicios?: ServicioDeOrdenDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => RepuestoDeOrdenDto)
    @ApiProperty({ type: () => RepuestoDeOrdenDto, isArray: true, required: false })
    repuestos?: RepuestoDeOrdenDto[];
}
