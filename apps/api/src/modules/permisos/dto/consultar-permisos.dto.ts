import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/** Órdenes que entiende `sp_Permisos_Listar`. Cualquier otro valor lo rechaza el DTO. */
export const ORDENES = ['nombre', 'nombre_desc', 'modulo', 'modulo_desc', 'estado', 'estado_desc'] as const;

export type Orden = (typeof ORDENES)[number];

/** Filtros del listado. La búsqueda, el orden y la paginación los resuelve el SP. */
export class ConsultarPermisosDto {
    @IsOptional()
    @IsString()
    @MaxLength(100)
    @ApiProperty({ type: String, required: false })
    busqueda?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @ApiProperty({ type: Number, required: false })
    pagina?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @ApiProperty({ type: Number, required: false })
    tamanioPagina?: number;

    @IsOptional()
    @IsIn(ORDENES)
    @ApiProperty({ enum: ORDENES, required: false })
    orden?: Orden;
}
