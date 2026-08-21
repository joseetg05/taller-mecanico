import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsDefined, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { MENSAJE_PRIORIDAD_INVALIDA, PRIORIDADES } from '../../ordenes/mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const VacioEsAusente = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value));

/**
 * Cuerpo de `POST /cotizaciones/:id/convertir` (#63).
 *
 * **Nada del contenido de la orden viaja acá**: los servicios y los repuestos salen de la cotización
 * —sólo los aprobados— y el cliente y el vehículo también. Lo único que se pide es lo que la
 * cotización **no tiene**: prioridad y fecha de entrega (§2.e).
 */
export class ConvertirCotizacionDto {
    /**
     * **Obligatoria**, aunque la columna sea nullable: es el criterio 3 del #65, y `OrdenesTrabajo` es
     * la misma tabla por las dos puertas. Ver el encabezado del procedimiento.
     */
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsDateString({}, { message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ApiProperty({ type: String, required: true, description: '**Obligatoria**, aunque la columna sea nullable: es el criterio 3 del #65, y `OrdenesTrabajo` es la misma tabla por las dos puertas. Ver el encabezado del procedimiento.' })
    fechaEstimadaEntrega: string;

    /**
     * §2.e: la cotización no tiene prioridad, así que la conversión pone una. Si no viene, `'Media'`
     * —el valor neutro—; los tres valores exactos se validan acá o el CHECK de la columna rebotaría
     * con un error de base.
     */
    @IsOptional()
    @IsIn(PRIORIDADES as unknown as string[], { message: MENSAJE_PRIORIDAD_INVALIDA })
    @ApiProperty({ type: String, required: false, description: '§2.e: la cotización no tiene prioridad, así que la conversión pone una. Si no viene, `\'Media\'` —el valor neutro—; los tres valores exactos se validan acá o el CHECK de la columna rebotaría con un error de base.' })
    prioridad?: string;

    @VacioEsAusente()
    @IsOptional()
    @IsString()
    @MaxLength(300)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    observaciones?: string;
}
