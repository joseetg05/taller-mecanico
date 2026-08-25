import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDefined, IsEmail, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, MaxLength, Min } from 'class-validator';
import { LARGO_CONTACTO_CARGO, LARGO_CONTACTO_NOMBRE, LARGO_CORREO, LARGO_TELEFONO, MENSAJE_CONTACTO_SIN_NOMBRE } from '../mensajes';
import { TelefonoValido } from '../../../common/validadores/telefono-valido.decorator';

/** Cadena vacia = campo ausente. Ver el comentario del helper en `proveedor.dto.ts`. */
const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/** Asociar un producto al proveedor con su costo de referencia (#95, criterio 1). */
export class AsignarProductoDto {
    @IsDefined()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number })
    productoId: number;

    @IsDefined()
    @IsNumber()
    @Min(0, { message: 'El costo de referencia no puede ser negativo.' })
    @ApiProperty({ type: Number, description: 'Costo de referencia al que se le compra a este proveedor.' })
    precioCompra: number;
}

/**
 * Corregir el costo (#95, §2.b).
 *
 * Endpoint aparte del de asignar: el criterio 3 pide **rechazar** el duplicado, y el precio de compra
 * cambia todo el tiempo. Sin esto habría que borrar la asociación y volver a crearla para corregirlo.
 */
export class ActualizarPrecioCompraDto {
    @IsDefined()
    @IsNumber()
    @Min(0, { message: 'El costo de referencia no puede ser negativo.' })
    @ApiProperty({ type: Number })
    precioCompra: number;
}

/** Un contacto del proveedor (#95, criterio 2). Se guarda en `ContactosProveedor`, que **existe**. */
export class ContactoProveedorDto {
    /* `@IsDefined` primero por `stopAtFirstError` (§5.2). */
    @IsDefined({ message: MENSAJE_CONTACTO_SIN_NOMBRE })
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CONTACTO_SIN_NOMBRE })
    @MaxLength(LARGO_CONTACTO_NOMBRE)
    @ApiProperty({ type: String, maxLength: LARGO_CONTACTO_NOMBRE })
    nombre: string;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_CONTACTO_CARGO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CONTACTO_CARGO })
    cargo?: string;

    @IsOptional()
    @IsString()
    @MaxLength(LARGO_TELEFONO)
    @TelefonoValido()
    @ApiPropertyOptional({ type: String, maxLength: LARGO_TELEFONO })
    telefono?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsEmail({}, { message: 'El correo del contacto no tiene un formato válido.' })
    @MaxLength(LARGO_CORREO)
    @ApiPropertyOptional({ type: String, maxLength: LARGO_CORREO })
    correo?: string;
}
