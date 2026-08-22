import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { MENSAJE_MOTIVO_REQUERIDO, MENSAJE_TIPO_INVALIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const MAXIMO_LINEAS = 50;

/** Las tres operaciones del criterio 1 y del criterio 3. */
export type TipoDeResolucion = 'total' | 'parcial' | 'rechazo';

/**
 * Cuerpo de `POST /cotizaciones/:id/resolucion` (#62).
 *
 * **Las listas son identificadores de línea** (`ServicioXCotizacionID`,
 * `ProductoXCotizacionID`), no de servicio ni de producto: la misma cotización puede tener dos
 * líneas del mismo repuesto, y aprobar «el repuesto 5» sería ambiguo. La lectura de la cotización
 * ya devuelve ese `id` en cada línea, así que la pantalla lo tiene a mano.
 */
export class ResolverCotizacionDto {
    @IsDefined({ message: MENSAJE_TIPO_INVALIDO })
    @IsIn(['total', 'parcial', 'rechazo'], { message: MENSAJE_TIPO_INVALIDO })
    @ApiProperty({ required: true })
    tipo: TipoDeResolucion;

    /** Sólo se leen en `'parcial'`. En `'total'` y `'rechazo'` el procedimiento las ignora. */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @IsInt({ each: true })
    @IsPositive({ each: true })
    @ApiProperty({ type: Number, isArray: true, required: false, description: 'Sólo se leen en `\'parcial\'`. En `\'total\'` y `\'rechazo\'` el procedimiento las ignora.' })
    servicios?: number[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @IsInt({ each: true })
    @IsPositive({ each: true })
    @ApiProperty({ type: Number, isArray: true, required: false })
    repuestos?: number[];

    /**
     * Criterio 3: obligatorio al rechazar. La validación de «obligatorio» la hace el procedimiento
     * —es una regla de negocio, no de forma— y acá sólo se valida el tipo y el largo: si el DTO lo
     * exigiera, un rechazo sin motivo daría un mensaje de campo y no el del criterio.
     */
    @IsOptional()
    @IsString({ message: MENSAJE_MOTIVO_REQUERIDO })
    @MaxLength(500)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'Criterio 3: obligatorio al rechazar. La validación de «obligatorio» la hace el procedimiento —es una regla de negocio, no de forma— y acá sólo se valida el tipo y el largo: si el DTO lo exigiera, un rechazo sin motivo daría un mensaje de campo y no el del criterio.' })
    motivo?: string;

    /**
     * Criterio 4. **La advertencia no rechaza**: el criterio permite continuar, así que lo único que
     * la API puede hacer es exigir que el llamador diga explícitamente que ya la vio. Sin esta
     * marca, el criterio se cumpliría sólo mientras nadie llame a la API directo — la misma solución
     * que el #53 usó con el kilometraje.
     */
    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false, description: 'Criterio 4. **La advertencia no rechaza**: el criterio permite continuar, así que lo único que la API puede hacer es exigir que el llamador diga explícitamente que ya la vio. Sin esta marca, el criterio se cumpliría sólo mientras nadie llame a la API directo — la misma solución que el #53 usó con el kilometraje.' })
    confirmaVencida?: boolean;
}
