import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsPositive, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * El cuerpo del consumo de repuestos (#70, criterio 1).
 *
 * **Sólo la bodega, y es opcional.** Qué líneas faltan lo deriva el procedimiento de los movimientos
 * ya registrados, y la autorización del criterio 2 sale del permiso de la sesión: si la bandera
 * viniera del cuerpo, la mandaría cualquiera.
 *
 * La bodega la agrega la decisión de la ronda de dudas: cuando un repuesto está en varias bodegas, el
 * mecánico elige de cuál sale. Sin ella el consumo salía siempre de `Productos.BodegaID` —la bodega
 * por omisión—, así que un producto con 0 ahí y 8 en otra dejaba la primera **en negativo** y pedía
 * autorización teniendo material en el taller.
 */
export class ConsumirRepuestosDto {
    /** Omitida, cada línea sale de la bodega por omisión de su producto, como antes. */
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiPropertyOptional({ type: Number, description: 'La bodega de la que sale **todo** el consumo. Omitida, cada línea usa la bodega por omisión de su producto.' })
    bodegaId?: number;

    /**
     * #93 — el motivo de la excepción, **obligatorio sólo si el consumo llega a dejar una existencia en
     * negativo** y el usuario tiene `inventario/autorizar-negativo`.
     *
     * No se puede exigir acá con `@IsNotEmpty`: en el consumo normal —el que no toca el negativo— no
     * aplica, y pedirlo siempre obligaría a inventar un motivo en cada consumo. Quien lo exige es
     * `sp_MovimientosInventario_Insertar`, que es el único que sabe si la existencia quedó bajo cero.
     */
    @IsOptional()
    @IsString()
    @MinLength(1)
    /* El largo tiene que coincidir con la columna, que es `varchar(300)` (§11.7). */
    @MaxLength(300)
    @ApiPropertyOptional({ type: String, maxLength: 300, description: 'Motivo de la autorización de existencia negativa. Obligatorio **sólo** si alguna línea deja la existencia bajo cero.' })
    motivoAutorizacion?: string;
}
