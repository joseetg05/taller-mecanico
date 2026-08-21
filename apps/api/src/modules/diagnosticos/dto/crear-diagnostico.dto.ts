import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsDefined, IsInt, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/** Un tope de sensatez: cincuenta líneas es un diagnóstico, no una lista de inventario. */
const MAXIMO_LINEAS = 50;

/**
 * Un servicio requerido (criterio 2).
 *
 * **Sin cantidad ni precio**, y no es un olvido: `ServiciosXDiagnosticos` sólo tiene
 * `DiagnosticoID` y `ServicioID`. El esquema pone los precios en la **cotización** (#60), que es la
 * que los congela. Ver el encabezado de `sql/procedimientos/diagnosticos.sql`.
 *
 * La lectura devuelve el `precioVigente` del catálogo para que la pantalla estime el costo.
 */
export class ServicioDelDiagnosticoDto {
    @IsInt()
    @IsPositive()
    servicioId: number;
}

/**
 * Un repuesto necesario (criterio 3). **Con cantidad** —la tabla la tiene— y **sin precio**, por lo
 * mismo que los servicios.
 */
export class RepuestoDelDiagnosticoDto {
    @IsInt()
    @IsPositive()
    productoId: number;

    /**
     * `Cantidad` es `decimal` en la tabla: hay repuestos que se miden en litros. `Min` con un valor
     * pequeño y no `IsPositive` para no rechazar medio litro.
     */
    @IsNumber()
    @Min(0.01)
    @Max(100000)
    cantidad: number;
}

/** Un mecánico adicional (criterio 4). El responsable se agrega solo en el procedimiento. */
export class MecanicoDelDiagnosticoDto {
    @IsInt()
    @IsPositive()
    empleadoId: number;
}

/**
 * Cuerpo de `POST /diagnosticos` (#55).
 *
 * **`estadoDiagnosticoId` no está**: el criterio 5 dice que el diagnóstico nace en `'Pendiente'`, y
 * el #56 y el #57 son los que lo mueven.
 *
 * Los dos obligatorios del criterio 5 —problema encontrado y mecánico responsable— llevan el
 * literal del criterio y no el texto por omisión de class-validator (la lección del #44).
 */
export class CrearDiagnosticoDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    recepcionId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    empleadoResponsableId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(1000)
    @SinEtiquetas()
    problemasEncontrados: string;

    /** Si no viene, el procedimiento usa `SYSDATETIME()`. */
    @IsOptional()
    @IsDateString()
    fechaHora?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @SinEtiquetas()
    pruebasRealizadas?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @SinEtiquetas()
    posiblesCausas?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @SinEtiquetas()
    recomendaciones?: string;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(9999)
    manoObraEstimadaHoras?: number;

    /** Texto en la tabla: `'1 día'`, `'2 a 3 horas'`. No un número de minutos. */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(50)
    @SinEtiquetas()
    tiempoEstimadoReparacion?: string;

    /**
     * La columna que **sí** existe para el dinero del diagnóstico. La pantalla la propone sumando
     * los precios vigentes del catálogo, y el usuario puede corregirla: es un **estimado**, no el
     * precio congelado — ése lo pone la cotización (#60).
     */
    @IsOptional()
    @IsNumber()
    @Min(0)
    costoEstimado?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => ServicioDelDiagnosticoDto)
    servicios?: ServicioDelDiagnosticoDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => RepuestoDelDiagnosticoDto)
    repuestos?: RepuestoDelDiagnosticoDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => MecanicoDelDiagnosticoDto)
    mecanicos?: MecanicoDelDiagnosticoDto[];
}
