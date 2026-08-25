import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsDefined, IsInt, IsOptional, IsPositive, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Un accesorio entregado con el vehículo. **Texto libre**: no hay catálogo de accesorios en el
 * esquema, así que la lista la escribe quien recibe.
 */
export class AccesorioDto {
    @IsString()
    /* `RecepcionesAccesorios.Descripcion` es varchar(150): con 200 el DTO dejaba pasar un texto
       que la columna rechaza, y el usuario recibía un 500 en vez del mensaje de validación. */
    @MaxLength(150)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    descripcion: string;
}

/**
 * Un daño visible. `zona` es **texto** en la tabla (`RecepcionesDanios.ZonaVehiculo`): si la
 * pantalla ofrece un desplegable de zonas, el juego de valores lo define la UI y no un catálogo
 * — no hay tabla de zonas.
 */
export class DanioDto {
    @IsString()
    @MaxLength(200)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    descripcion: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(50)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    zona?: string;
}

/** Un tope de sensatez: veinte accesorios o veinte daños es un formulario, no una lista. */
const MAXIMO_RENGLONES = 20;

/**
 * Cuerpo de `POST /recepciones` (#53).
 *
 * **`codigoRecepcion` no está**: lo genera el procedimiento (RF-074, criterio 2), con el mismo
 * patrón que el #49 dejó escrito en `CONTEXTO-DESARROLLO.md` §4.
 *
 * Los cuatro obligatorios del criterio 3 llevan el literal del criterio y no el texto por
 * omisión de class-validator — la lección del #44.
 */
export class CrearRecepcionDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    clienteId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    vehiculoId: number;

    /** «Persona que recibe» del criterio 3. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true, description: '«Persona que recibe» del criterio 3.' })
    empleadoRecibeId: number;

    /**
     * `Min(0)` y no `IsPositive`: **un vehículo nuevo tiene 0 km**, y rechazarlo sería un error
     * en el caso más simple. El criterio 4 se ocupa de cuando es *menor al último*, que es otra
     * cosa.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @Min(0, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true, description: '`Min(0)` y no `IsPositive`: **un vehículo nuevo tiene 0 km**, y rechazarlo sería un error en el caso más simple. El criterio 4 se ocupa de cuando es *menor al último*, que es otra cosa.' })
    kilometrajeActual: number;

    /** Si no viene, el procedimiento usa `SYSDATETIME()`: el vehículo entró ahora. */
    @IsOptional()
    @IsDateString()
    @ApiProperty({ type: String, required: false, description: 'Si no viene, el procedimiento usa `SYSDATETIME()`: el vehículo entró ahora.' })
    fechaHoraIngreso?: string;

    /*
     * `NivelCombustible`, `MotivoVisita`, `DescripcionProblema` y `FechaEstimadaEntrega` son
     * `NOT NULL` en la tabla (corregido en la revisión general en vivo — antes se trataban
     * como opcionales y el alta rompía con un 515 crudo). Obligatorios de verdad, con el
     * mismo literal del criterio 3.
     */
    /** «Nivel aproximado», así que es texto: `'1/2'`, `'Reserva'`, `'Lleno'`. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    /* `Recepciones.NivelCombustible` es varchar(10). Las opciones de la pantalla —`Reserva`,
       `1/4`, `1/2`, `3/4`, `Lleno`— entran de sobra; el tope de 20 dejaba pasar textos que la
       columna rechazaba con un 500. */
    @MaxLength(10)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true, description: '«Nivel aproximado», así que es texto: `\'1/2\'`, `\'Reserva\'`, `\'Lleno\'`.' })
    nivelCombustible: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(200)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    motivoVisita: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(500)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    descripcionProblema: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsDateString({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: String, required: true })
    fechaEstimadaEntrega: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    /* `Recepciones.Observaciones` es varchar(300), no 500. */
    @MaxLength(300)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    observaciones?: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_RENGLONES)
    @ValidateNested({ each: true })
    @Type(() => AccesorioDto)
    @ApiProperty({ type: () => AccesorioDto, isArray: true, required: false })
    accesorios?: AccesorioDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_RENGLONES)
    @ValidateNested({ each: true })
    @Type(() => DanioDto)
    @ApiProperty({ type: () => DanioDto, isArray: true, required: false })
    danios?: DanioDto[];

    /**
     * La marca del criterio 4. `true` significa **«vi la advertencia y confirmo»**.
     *
     * Sin esto el criterio se cumpliría sólo si nadie llama a la API directo, y este proyecto ya
     * aprendió tres veces que eso no alcanza (#33, #36, #51). Con esto, la diferencia entre «el
     * usuario aceptó» y «el aviso no se mostró» queda en la petición.
     */
    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false, description: 'La marca del criterio 4. `true` significa **«vi la advertencia y confirmo»**. Sin esto el criterio se cumpliría sólo si nadie llama a la API directo, y este proyecto ya aprendió tres veces que eso no alcanza (#33, #36, #51). Con esto, la diferencia entre «el usuario aceptó» y «el aviso no se mostró» queda en la petición.' })
    kilometrajeConfirmado?: boolean;
}
