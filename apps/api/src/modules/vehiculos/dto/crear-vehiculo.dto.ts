import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDefined, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Los largos son los reales de la tabla: `Placa` varchar(20), `VIN` (50), `Color` (30),
 * `Cilindraje` (20), `Observaciones` (500). Truncar acá evita el error crudo de la base.
 *
 * `@SinEtiquetas()` va en los campos de **texto libre** desde el primer día (#39): el
 * módulo nuevo no nace con el agujero que ese tiquete cerró. Placa, VIN, color, cilindraje
 * y observaciones son texto que el usuario escribe.
 *
 * `FechaIngresoRegistro` **no está**: la pone el DEFAULT de la tabla. Mandarla desde la API
 * es pedir el desfase de zona que costó el #31, y el `whitelist` del ValidationPipe la
 * rechazaría igual.
 */

/**
 * Un campo opcional que llega como cadena vacía es un campo **que no se llenó**, no un dato
 * inválido: el formulario manda `''` cuando el usuario no escribe nada. Mismo criterio que
 * `CrearClienteDto`.
 */
const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * El año más viejo que se acepta. No es un dato de la tabla —`Anio` es un `int` suelto—
 * sino una cota de sensatez: sin ella un dedazo entra como `20200` y la grilla lo muestra.
 */
export const ANIO_MINIMO = 1900;

/** Y el techo: el año que viene, porque los modelos se venden adelantados. */
export const ANIO_MAXIMO = new Date().getFullYear() + 1;

export class CrearVehiculoDto {
    /*
     * Los cuatro que el criterio 3 nombra —cliente, placa, marca y modelo— más los tres
     * catálogos que son NOT NULL en la tabla. Si éstos no se exigieran acá, el INSERT
     * fallaría con un error del motor en vez del literal del criterio.
     */
    /*
     * El literal del criterio 3 también acá, y no el texto por omisión de class-validator:
     * el criterio dice que **sin cliente, placa o marca y modelo** el mensaje es
     * 'Debe completar los campos obligatorios.', y un `'clienteId must be a positive
     * number'` no cumple ese criterio aunque el efecto —no guardar— sea el mismo.
     *
     * `IsDefined` va explícito porque `IsInt` no se queja de un campo ausente si el
     * `whitelist` ya lo quitó del objeto.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true, description: 'El literal del criterio 3 también acá, y no el texto por omisión de class-validator: el criterio dice que **sin cliente, placa o marca y modelo** el mensaje es \'Debe completar los campos obligatorios.\', y un `\'clienteId must be a positive number\'` no cumple ese criterio aunque el efecto —no guardar— sea el mismo. `IsDefined` va explícito porque `IsInt` no se queja de un campo ausente si el `whitel' })
    clienteId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    placa: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    marcaId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    modeloId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    tipoVehiculoId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    tipoCombustibleId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number, required: true })
    categoriaVehiculoId: number;

    /*
     * `Vehiculos.VIN` es `VARCHAR(30) NOT NULL` en el esquema real (corregido en la revisión
     * general en vivo — la premisa anterior de este DTO, que la columna admitía NULL, era
     * incorrecta y hacía que el alta rompiera con un 515 crudo). Obligatorio de verdad.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(30)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    vin: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @Min(ANIO_MINIMO)
    @Max(ANIO_MAXIMO)
    @ApiProperty({ type: Number, required: true })
    anio: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(30)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    color: string;

    /** Texto y no número: en la tabla es `varchar` ('1.8L', '2000cc'). */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(15)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true, description: 'Texto y no número: en la tabla es `varchar` (\'1.8L\', \'2000cc\').' })
    cilindraje: string;

    /** Un kilometraje negativo no existe; `0` sí, para un vehículo nuevo. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @Min(0)
    @ApiProperty({ type: Number, required: true, description: 'Un kilometraje negativo no existe; `0` sí, para un vehículo nuevo.' })
    kilometrajeActual: number;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(500)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    observaciones?: string;

    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false })
    activo?: boolean;
}
