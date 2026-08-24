import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CORREO_INVALIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Los dos únicos valores que acepta `CK_Clientes_TipoCliente`, **sin tilde**.
 *
 * Se validan acá y no sólo en el procedimiento para que un `'Físico'` con tilde reciba un
 * 400 con un mensaje legible en vez de llegar al CHECK de la tabla y volver como error
 * crudo del motor. Es la misma trampa que `Empleados.EstadoLaboral` en la #32.
 */
export const TIPOS_DE_CLIENTE = ['Fisico', 'Juridico'] as const;

/**
 * Los largos son los reales de la tabla (§2.a de la #40): `varchar(10)`, `(20)`, `(150)`,
 * `(20)`, `(100)` y `(200)`. Truncar acá evita el error de la base.
 *
 * `@SinEtiquetas()` va en los campos de **texto libre** desde el primer día (#39): el
 * módulo nuevo no nace con el agujero que ese tiquete acaba de cerrar. El correo ya lo
 * cubre `@IsEmail` y el tipo lo cubre `@IsIn`.
 */
/**
 * Un campo opcional que llega como cadena vacía es un campo **que no se llenó**, no un
 * dato inválido: el formulario manda `''` cuando el usuario no escribe nada.
 *
 * Sin esto, `@IsOptional()` no alcanza —sólo saltea `null` y `undefined`— y dejar el
 * correo en blanco respondería 'El correo no tiene un formato válido.', que contradice el
 * criterio 4: sin correo el cliente se guarda igual.
 */
const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

export class CrearClienteDto {
    @IsIn(TIPOS_DE_CLIENTE, { message: 'El tipo de cliente debe ser Físico o Jurídico.' })
    @ApiProperty({ enum: TIPOS_DE_CLIENTE, required: true })
    tipoCliente!: (typeof TIPOS_DE_CLIENTE)[number];

    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(20)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    identificacion!: string;

    /** Nombre o razón social: es el mismo campo para una persona física y para una jurídica. */
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(150)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true, description: 'Nombre o razón social: es el mismo campo para una persona física y para una jurídica.' })
    nombre!: string;

    /*
     * Los tres opcionales son opcionales de verdad: las columnas admiten NULL y el
     * criterio 2 sólo exige tipo, identificación y nombre. Una cadena vacía llega como
     * NULL a la base, que la convierte el `NULLIF` del procedimiento.
     */
    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'Los tres opcionales son opcionales de verdad: las columnas admiten NULL y el criterio 2 sólo exige tipo, identificación y nombre. Una cadena vacía llega como NULL a la base, que la convierte el `NULLIF` del procedimiento.' })
    telefono?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsEmail({}, { message: MENSAJE_CORREO_INVALIDO })
    @MaxLength(100)
    @ApiProperty({ type: String, required: false })
    correo?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(200)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    direccion?: string;

    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false })
    activo?: boolean;
}
