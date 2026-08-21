import { IsDefined, IsInt, IsOptional, IsPositive, Max, Min } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../../../common/mensajes';

const ANIO_MINIMO = 1950;
const ANIO_MAXIMO = 2100;

/**
 * Cuerpo de `POST /productos/:id/compatibilidades` (#83).
 *
 * **Los dos años son opcionales**, y eso significa algo (§2.c): los dos nulos son «sirve para cualquier
 * año»; uno solo, «desde X en adelante» o «hasta X». La comparación del criterio 3 sólo corre cuando
 * vienen los dos.
 *
 * `marcaVehiculoId` viaja aunque `ModelosVehiculos` ya sepa a qué marca pertenece el modelo: **la
 * columna existe en la tabla y es parte de la llave**. El procedimiento valida que las dos coincidan,
 * porque las `FK` aceptan la combinación cruzada.
 */
export class AgregarCompatibilidadDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    marcaVehiculoId: number;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    modeloVehiculoId: number;

    @IsOptional()
    @IsInt()
    @Min(ANIO_MINIMO)
    @Max(ANIO_MAXIMO)
    anioDesde?: number;

    @IsOptional()
    @IsInt()
    @Min(ANIO_MINIMO)
    @Max(ANIO_MAXIMO)
    anioHasta?: number;
}
