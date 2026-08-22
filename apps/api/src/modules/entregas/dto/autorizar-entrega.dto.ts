import { IsDefined, IsString, MaxLength, MinLength } from 'class-validator';
import { RegistrarEntregaDto } from './registrar-entrega.dto';
import { MENSAJE_MOTIVO_REQUERIDO } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

/**
 * Cuerpo de `POST /ordenes/:id/entrega/autorizar` (#77).
 *
 * **Extiende el de la entrega normal**: la autorización no es otra operación, es la misma con una
 * excepción encima. Heredar en vez de copiar es lo que garantiza que las dos rutas pidan los mismos
 * datos — si se duplicara, un campo agregado en una quedaría faltando en la otra.
 *
 * **Sin marca de «omitir pendientes»** a propósito: eso lo decide el endpoint, que exige el permiso. Si
 * el cliente pudiera mandarla, el criterio 1 no existiría.
 */
export class AutorizarEntregaDto extends RegistrarEntregaDto {
    /**
     * Criterio 3: obligatorio. `varchar(300)` es el largo de `Bitacoras.Descripcion` disponible para
     * esto; **no hay columna propia** (§2.c), así que este texto es el único registro del por qué.
     */
    @IsDefined({ message: MENSAJE_MOTIVO_REQUERIDO })
    @IsString({ message: MENSAJE_MOTIVO_REQUERIDO })
    @MinLength(1, { message: MENSAJE_MOTIVO_REQUERIDO })
    @MaxLength(300)
    @SinEtiquetas()
    motivoAutorizacion: string;
}
