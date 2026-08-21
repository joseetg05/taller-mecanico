import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsDefined, IsEmail, IsInt, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Cuerpo de `POST /empleados` (#73).
 *
 * **Cada `MaxLength` es el largo real de su columna** —20, 150, 20, 100, 200, 50, 100—, no un número
 * redondo: un DTO más ancho que la columna convierte un mensaje de validación en un 500, que es el
 * defecto que el #53 pagó tres veces.
 *
 * **`puesto` es obligatorio acá y nullable en la tabla** (§2.b). Es una regla de aplicación: el
 * criterio 2 dice qué tiene que fallar, no qué tiene permitido pasar.
 *
 * **`usuarioId` es el «usuario asociado» del criterio 1**, y no es una columna de `Empleados`: el
 * procedimiento escribe `Usuarios.EmpleadoID` en la misma transacción (§2.a).
 */
export class CrearEmpleadoDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    identificacion: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(150)
    @SinEtiquetas()
    nombre: string;

    /** Obligatorio por el criterio 2 aunque la columna admita nulos. Tope **50**, el real. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MinLength(1, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(50)
    @SinEtiquetas()
    puesto: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    telefono?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
    @MaxLength(100)
    correo?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(200)
    @SinEtiquetas()
    direccion?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsDateString()
    fechaContratacion?: string;

    /**
     * Texto libre a propósito (§2.d): **de acá sale «quién es mecánico»** —el desplegable de citas y el
     * del #67 filtran por «tiene especialidad»—, así que un catálogo cerrado acá cambiaría esa regla
     * sin que nadie lo pidiera.
     */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(100)
    @SinEtiquetas()
    especialidad?: string;

    /** `EstadoLaboral` es `bit`: Activo o Inactivo. «Suspendido» es del #74 y necesita otra columna. */
    @IsOptional()
    @IsBoolean()
    activo?: boolean;

    @IsOptional()
    @IsInt()
    @IsPositive()
    usuarioId?: number;
}
