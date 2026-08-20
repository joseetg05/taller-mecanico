import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, Max, MaxLength, Min } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { ANIO_MAXIMO, ANIO_MINIMO } from './crear-vehiculo.dto';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `PATCH /vehiculos/:id` (#45, criterio 1). Todos los campos son opcionales: lo
 * que no viaja no se toca, y el procedimiento lo resuelve con parámetros en NULL.
 *
 * **No acepta `activo`.** El estado tiene un solo camino: `PATCH /vehiculos/:id/estado`, que
 * va por `sp_Vehiculos_CambiarEstado`. Misma decisión que el #36 en roles y el #41 en
 * clientes, y por el mismo motivo: con dos caminos hay que repetir cada regla futura en los
 * dos. El `whitelist` del `ValidationPipe` global hace que mandarlo acá responda 400 en vez
 * de ignorarlo en silencio.
 *
 * **Se declara campo por campo y no con `PartialType(CrearVehiculoDto)`** porque los
 * opcionales se comportan distinto: en el alta una cadena vacía es «no lo llenó» y se guarda
 * como NULL; acá es **«bórralo»**, y es la única forma de quitarle el VIN o el color a un
 * vehículo que ya lo tenía. El `@Transform` del alta convertiría ese `''` en `undefined` y el
 * borrado nunca llegaría a la base.
 */
export class ActualizarVehiculoDto {
    @IsOptional()
    @IsInt()
    @IsPositive()
    clienteId?: number;

    /*
     * La placa **no se puede vaciar**: es obligatoria. Mandar `''` sería querer dejar sin
     * placa al vehículo, y eso no es un caso de uso — el procedimiento además conserva la
     * que había. Por eso `@IsNotEmpty` cuando viaja, igual que en el alta.
     */
    @IsOptional()
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    placa?: string;

    @IsOptional()
    @IsInt()
    @IsPositive()
    marcaId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    modeloId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    tipoVehiculoId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    tipoCombustibleId?: number;

    @IsOptional()
    @IsInt()
    @IsPositive()
    categoriaVehiculoId?: number;

    /*
     * Los cuatro de texto libre: `''` los borra. `@IsOptional()` a secas y **sin**
     * `@VacioEsAusente`, que es lo que los distingue del alta.
     */
    @IsOptional()
    @IsString()
    @MaxLength(50)
    @SinEtiquetas()
    vin?: string;

    @IsOptional()
    @IsString()
    @MaxLength(30)
    @SinEtiquetas()
    color?: string;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    cilindraje?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    @SinEtiquetas()
    observaciones?: string;

    /*
     * Los dos numéricos **no tienen cadena vacía**: no hay forma de decir «bórralo» con un
     * `int`. Se manda `null` explícito, y el servicio lo traduce al interruptor
     * `@LimpiarAnio` / `@LimpiarKilometraje` del procedimiento.
     *
     * Es fiero, pero la alternativa es que un kilometraje mal cargado no se pueda borrar
     * nunca. El tipo lo dice: `number | null`, no `number | undefined`.
     */
    @IsOptional()
    @IsInt()
    @Min(ANIO_MINIMO)
    @Max(ANIO_MAXIMO)
    anio?: number | null;

    @IsOptional()
    @IsInt()
    @Min(0)
    kilometrajeActual?: number | null;

    /*
     * `activo` **no se declara acá a propósito**, y no alcanza con documentarlo: una
     * propiedad declarada es una propiedad que el `whitelist` **acepta**, así que ponerla
     * —aunque fuera como `never`— haría que mandar `activo` pasara y se ignorara en
     * silencio, que es exactamente lo contrario de lo que se busca. Ausente, el
     * `ValidationPipe` responde 400 'property activo should not exist'.
     */
}
