import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { MENSAJE_NOMBRE_REQUERIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo del alta de un elemento de catálogo (#48).
 *
 * `@MaxLength(100)` es el largo de la columna más grande (`Nombre` de marcas y modelos); los
 * otros tres catálogos son `varchar(50)` y su procedimiento los trunca — el DTO no puede
 * saber cuál es sin mirar la ruta, así que el techo es el mayor y la base pone el suyo.
 *
 * `@SinEtiquetas()` desde el primer día (#39): el nombre es texto libre.
 */
export class CrearElementoDto {
    @IsString({ message: MENSAJE_NOMBRE_REQUERIDO })
    @IsNotEmpty({ message: MENSAJE_NOMBRE_REQUERIDO })
    @MaxLength(100)
    @SinEtiquetas()
    nombre: string;

    /**
     * **Sólo los modelos** (criterio 2). El servicio lo exige cuando la ruta es `modelos` y lo
     * rechaza cuando no lo es: mandar `marcaId` a un catálogo que no lo tiene es un error del
     * llamador, no algo que ignorar en silencio.
     */
    @IsOptional()
    @IsInt()
    @IsPositive()
    marcaId?: number;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}

/**
 * Cuerpo de la edición. El nombre es opcional —lo que no viaja no se toca— pero **no puede
 * venir vacío**: mandar `''` es querer dejar sin nombre al registro, y el criterio 3 lo
 * prohíbe.
 *
 * **No acepta `activo`**: el estado tiene su propio endpoint, como en todos los módulos desde
 * el #36. Ausente del DTO, el `whitelist` responde 400.
 */
export class ActualizarElementoDto {
    @IsOptional()
    @IsString({ message: MENSAJE_NOMBRE_REQUERIDO })
    @IsNotEmpty({ message: MENSAJE_NOMBRE_REQUERIDO })
    @MaxLength(100)
    @SinEtiquetas()
    nombre?: string;

    /** Mover un modelo a otra marca. El procedimiento revalida la unicidad en la de destino. */
    @IsOptional()
    @IsInt()
    @IsPositive()
    marcaId?: number;
}

/** Cuerpo de `PATCH /:catalogo/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoElementoDto {
    @IsBoolean()
    activo: boolean;
}
