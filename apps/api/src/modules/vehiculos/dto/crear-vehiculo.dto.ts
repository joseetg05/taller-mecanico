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
    clienteId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    placa: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    marcaId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    modeloId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    tipoVehiculoId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    tipoCombustibleId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    categoriaVehiculoId: number;

    /*
     * El VIN es opcional de verdad: la columna admite NULL, y **dos vehículos sin VIN no
     * son un duplicado** — el procedimiento sólo lo compara si viene.
     */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(50)
    @SinEtiquetas()
    vin?: string;

    @IsOptional()
    @IsInt()
    @Min(ANIO_MINIMO)
    @Max(ANIO_MAXIMO)
    anio?: number;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(30)
    @SinEtiquetas()
    color?: string;

    /** Texto y no número: en la tabla es `varchar` ('1.8L', '2000cc'). */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    cilindraje?: string;

    /** Un kilometraje negativo no existe; `0` sí, para un vehículo nuevo. */
    @IsOptional()
    @IsInt()
    @Min(0)
    kilometrajeActual?: number;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(500)
    @SinEtiquetas()
    observaciones?: string;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}
