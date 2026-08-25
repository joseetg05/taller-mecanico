import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * El `CHECK` real de la base, medido en `Clientes`, `Empleados`, `Proveedores` y
 * `ContactosProveedor` (los cuatro son idénticos, letra por letra):
 *
 * ```sql
 * [Telefono] IS NULL OR len(Trim([Telefono])) >= 8 AND NOT [Telefono] LIKE ' %'
 *   AND NOT [Telefono] LIKE '% %' AND NOT [Telefono] LIKE '%[^0-9]%'
 * ```
 *
 * Es decir: **sólo dígitos** (sin guiones, sin espacios) y al menos 8. Ningún DTO de
 * estos cuatro módulos lo validaba — un teléfono con guion (`"8811-2233"`, el formato que
 * cualquiera escribiría en Costa Rica) pasaba el `ValidationPipe` y rompía con un `500`
 * crudo al llegar al `INSERT`. Se encontró insertando datos de prueba reales. Mismo
 * patrón —una restricción de la base que ningún DTO refleja— ya visto varias veces en la
 * revisión general del sistema (`docs/REVISION-GENERAL-HALLAZGOS.md`).
 */
const SOLO_DIGITOS_MIN_8 = /^[0-9]{8,}$/;

export const MENSAJE_TELEFONO_INVALIDO = 'El teléfono debe tener sólo números, sin espacios ni guiones, y al menos 8 dígitos.';

export function contieneTelefonoValido(valor: unknown): boolean {
    if (typeof valor !== 'string') {
        return false;
    }

    return SOLO_DIGITOS_MIN_8.test(valor);
}

export function TelefonoValido(opciones?: ValidationOptions) {
    return function (objetivo: object, propiedad: string): void {
        registerDecorator({
            name: 'telefonoValido',
            target: objetivo.constructor,
            propertyName: propiedad,
            options: { message: MENSAJE_TELEFONO_INVALIDO, ...opciones },
            validator: {
                validate: (valor: unknown): boolean => contieneTelefonoValido(valor),
                defaultMessage: (): string => MENSAJE_TELEFONO_INVALIDO
            }
        });
    };
}
