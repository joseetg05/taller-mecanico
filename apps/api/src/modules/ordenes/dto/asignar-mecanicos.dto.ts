import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsDefined, IsInt, IsPositive, ValidateNested } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';

const MAXIMO_MECANICOS = 20;

export class MecanicoAsignadoDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsInt({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsPositive({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    empleadoId: number;
}

/**
 * Cuerpo de `PATCH /ordenes/:id/mecanicos` (#67).
 *
 * **La lista es aditiva, no un reemplazo**: `EmpleadosXOrdenesTrabajo` guarda también las horas
 * trabajadas, así que interpretar «la lista completa» borraría actividad que nadie pidió borrar.
 * Quitar es la otra operación —`DELETE /ordenes/:id/mecanicos/:empleadoId`— y tiene su propia
 * confirmación (criterio 3).
 *
 * Por eso `@ArrayNotEmpty`: una lista vacía no significa «quitar a todos», significa que el cliente
 * se equivocó.
 */
export class AsignarMecanicosDto {
    @IsDefined({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @IsArray({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ArrayNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @ArrayMaxSize(MAXIMO_MECANICOS)
    @ValidateNested({ each: true })
    @Type(() => MecanicoAsignadoDto)
    mecanicos: MecanicoAsignadoDto[];
}
