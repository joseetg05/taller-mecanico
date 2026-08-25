import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDefined, IsEmail, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import {
    LARGO_CONDICIONES_PAGO,
    LARGO_CONTACTO_CARGO,
    LARGO_CONTACTO_NOMBRE,
    LARGO_CORREO,
    LARGO_DIRECCION,
    LARGO_IDENTIFICACION,
    LARGO_RAZON_SOCIAL,
    LARGO_TELEFONO,
    MENSAJE_CAMPOS_OBLIGATORIOS
} from '../mensajes';
import { TelefonoValido } from '../../../common/validadores/telefono-valido.decorator';

/**
 * Cadena vacía = campo ausente, el mismo helper que ya usan clientes, empleados y vehículos.
 *
 * Sin esto un correo opcional **en blanco** no se puede guardar: la pantalla manda `''`, `@IsEmail`
 * lo rechaza con «no tiene un formato válido» y el 400 llega aunque el usuario no haya escrito nada.
 * Sólo hace falta en los correos: el servicio ya traduce `''` a `NULL` con `?.trim() || null`, y
 * `@IsString` acepta la cadena vacía sin quejarse.
 */
const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Los datos del contacto principal (#94, criterio 1).
 *
 * **Se guardan de verdad**: `ContactosProveedor` existe en la base —los documentos del #94 y del #95
 * dicen que no, y están equivocados—. Lo que la tabla no tiene es `EsPrincipal`, así que «principal»
 * es el contacto de menor id: el primero que se cargó.
 */
class ContactoPrincipalDto {
    @IsOptional()
    @IsString()
    @MaxLength(LARGO_CONTACTO_NOMBRE)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CONTACTO_NOMBRE, description: 'Vacío **quita** el contacto: la columna `Nombre` es `NOT NULL`, así que no hay «vaciarlo».' })
    contactoNombre?: string;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_CONTACTO_CARGO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CONTACTO_CARGO })
    contactoCargo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_TELEFONO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_TELEFONO })
    contactoTelefono?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsEmail({}, { message: 'El correo del contacto no tiene un formato válido.' })
    @MaxLength(LARGO_CORREO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CORREO })
    contactoCorreo?: string;
}

/**
 * Alta de proveedor (#94, criterios 1, 2 y 3).
 *
 * Los `@MaxLength` **coinciden con la columna**, no con un número redondo: si el DTO admitiera más, el
 * usuario recibiría un 500 en vez de un mensaje de validación (§11.7).
 */
export class CrearProveedorDto extends ContactoPrincipalDto {
    /*
     * `@IsDefined` **primero** por `stopAtFirstError` (§5.2): si va después, el campo ausente da el
     * mensaje del validador de tipo en vez del literal del criterio 2.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(LARGO_IDENTIFICACION)
    @ApiProperty({ type: String, maxLength: LARGO_IDENTIFICACION })
    identificacion: string;

    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(LARGO_RAZON_SOCIAL)
    @ApiProperty({ type: String, maxLength: LARGO_RAZON_SOCIAL })
    razonSocial: string;

    /**
     * FK contra `TiposIdentificaciones` (#198, mergeado a `main` después de escrito este módulo):
     * reemplazó el texto libre `TipoIdentificacion VARCHAR(15)` por esta columna `NOT NULL`. El
     * catálogo se consulta en `GET /tipos-identificaciones`.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: Number })
    tipoIdentificacionId: number;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_TELEFONO)
    @TelefonoValido()
    @ApiPropertyOptional({ type: String, maxLength: LARGO_TELEFONO })
    telefono?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
    @MaxLength(LARGO_CORREO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CORREO })
    correo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_DIRECCION)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_DIRECCION })
    direccion?: string;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_CONDICIONES_PAGO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CONDICIONES_PAGO })
    condicionesPago?: string;
}

/**
 * Edición (#94, criterio 1).
 *
 * **No lleva `activo`**: cambiar el estado es otro hecho y tiene su propio endpoint. Mezclarlos hace
 * que editar un teléfono pueda desactivar un proveedor sin que nadie lo haya pedido.
 */
export class ActualizarProveedorDto extends CrearProveedorDto {}

export class CambiarEstadoProveedorDto {
    @IsDefined()
    @IsBoolean()
    @ApiProperty({ type: Boolean })
    activo: boolean;
}
