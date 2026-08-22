import { Transform } from 'class-transformer';
import { IsBoolean, IsDefined, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { MENSAJE_NOMBRE_REQUERIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `POST /inventario/bodegas` (#86).
 *
 * **Sin `descripcion`** (§2.a): la columna **no existe** en `Bodegas`. El formulario tampoco la muestra
 * — un campo que no se guarda es peor que no tenerlo—. Petición de esquema anotada en
 * `sql/procedimientos/inventario.sql`.
 *
 * Los largos son los de las columnas: `Nombre varchar(100)`, `Ubicacion varchar(175)`.
 */
export class CrearBodegaDto {
    @IsDefined({ message: MENSAJE_NOMBRE_REQUERIDO })
    @IsString({ message: MENSAJE_NOMBRE_REQUERIDO })
    @MinLength(1, { message: MENSAJE_NOMBRE_REQUERIDO })
    @MaxLength(100)
    @SinEtiquetas()
    nombre: string;

    @IsOptional()
    @IsString()
    @MaxLength(175)
    @SinEtiquetas()
    ubicacion?: string;

    @IsOptional()
    @IsBoolean()
    activo?: boolean;
}

/**
 * Cuerpo de `PATCH /inventario/bodegas/:id` (#86). **Parcial**: lo que no viaja no se toca.
 *
 * **Sin `activo`** a propósito: el estado tiene su propio endpoint porque el criterio 3 le pone una
 * regla que no aplica al resto de los campos. Mandarlo acá responde 400.
 */
export class ActualizarBodegaDto {
    @IsOptional()
    @IsString({ message: MENSAJE_NOMBRE_REQUERIDO })
    @MinLength(1, { message: MENSAJE_NOMBRE_REQUERIDO })
    @MaxLength(100)
    @SinEtiquetas()
    nombre?: string;

    /** `null` o cadena vacía **borran** la ubicación; `undefined` la conserva. */
    @IsOptional()
    @ValidateIf((_objeto, valor) => valor !== null && valor !== '')
    @IsString()
    @MaxLength(175)
    @SinEtiquetas()
    ubicacion?: string | null;
}

export class CambiarEstadoBodegaDto {
    @Transform(({ value }) => (value === 1 || value === '1' ? true : value === 0 || value === '0' ? false : value))
    @IsDefined()
    @IsBoolean()
    activo: boolean;
}
