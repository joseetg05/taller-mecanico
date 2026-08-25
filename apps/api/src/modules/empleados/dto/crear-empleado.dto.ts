import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsDefined, IsEmail, IsInt, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';
import { TelefonoValido } from '../../../common/validadores/telefono-valido.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Cuerpo de `POST /empleados` (#73).
 *
 * **Cada `MaxLength` es el largo real de su columna** —20, 150, 20, 100, 200, 50, 100—, no un número
 * redondo: un DTO más ancho que la columna convierte un mensaje de validación en un 500, que es el
 * defecto que el #53 pagó tres veces.
 *
 * **`puestoEmpleadoId` es una FK contra `PuestosEmpleados`** (alineación con el esquema oficial del
 * hosting, fase 2): el puesto dejó de ser texto libre. `Especialidad` se eliminó -- el esquema oficial
 * no la tiene; si el negocio la necesita es una petición al dueño del esquema (ticket #220).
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

    /** FK contra `PuestosEmpleados`, obligatoria: el catálogo sale de `GET /empleados/catalogos`. */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    puestoEmpleadoId: number;

    /**
     * FK contra `TiposIdentificaciones` (#198): mismo catálogo que ya usan clientes y proveedores.
     * El endpoint para consultarlo es `GET /tipos-identificaciones`.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    tipoIdentificacionId: number;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    @TelefonoValido()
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

    /** NOT NULL en el esquema oficial (`CH_Empleados_FechaContratacion`: no puede ser futura). */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsDateString({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    fechaContratacion: string;

    /** `EstadoLaboral` es `bit`: Activo o Inactivo. «Suspendido» es del #74 y necesita otra columna. */
    @IsOptional()
    @IsBoolean()
    activo?: boolean;

    @IsOptional()
    @IsInt()
    @IsPositive()
    usuarioId?: number;
}
