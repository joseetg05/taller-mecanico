import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MENSAJE_CAMPOS_OBLIGATORIOS } from '../mensajes';
import { MecanicoDelDiagnosticoDto, RepuestoDelDiagnosticoDto, ServicioDelDiagnosticoDto } from './crear-diagnostico.dto';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

const MAXIMO_LINEAS = 50;

/**
 * Cuerpo de `PATCH /diagnosticos/:id` (#56, criterios 1 y 6).
 *
 * **No acepta `estadoDiagnosticoId`.** El estado tiene un solo camino,
 * `PATCH /diagnosticos/:id/estado`, que es el que valida la máquina de estados y registra el «quién
 * y cuándo». Con dos caminos habría que repetir esa máquina en los dos.
 *
 * **Las tres listas son `undefined` o completas**, no incrementales: mandar `servicios` reemplaza la
 * lista entera, y `[]` la vacía. Ausente la deja como está. Sin esa distinción no habría forma de
 * quitar el último repuesto de un diagnóstico.
 */
export class ActualizarDiagnosticoDto {
    @IsOptional()
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: false })
    empleadoResponsableId?: number;

    /**
     * Obligatorio **cuando viaja**: mandar `''` es querer dejar el diagnóstico sin problema
     * encontrado, y el criterio 5 del #55 lo prohíbe.
     */
    @IsOptional()
    @IsString()
    @IsNotEmpty({ message: MENSAJE_CAMPOS_OBLIGATORIOS })
    @MaxLength(1000)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'Obligatorio **cuando viaja**: mandar `\'\'` es querer dejar el diagnóstico sin problema encontrado, y el criterio 5 del #55 lo prohíbe.' })
    problemasEncontrados?: string;

    /* Los tres opcionales de texto: `''` los limpia, ausentes los conservan. */
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false, description: 'Los tres opcionales de texto: `\'\'` los limpia, ausentes los conservan.' })
    pruebasRealizadas?: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    posiblesCausas?: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    recomendaciones?: string;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(9999)
    @ApiProperty({ type: Number, required: false })
    manoObraEstimadaHoras?: number;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: false })
    tiempoEstimadoReparacion?: string;

    @IsOptional()
    @IsNumber()
    @Min(0)
    @ApiProperty({ type: Number, required: false })
    costoEstimado?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => ServicioDelDiagnosticoDto)
    @ApiProperty({ type: () => ServicioDelDiagnosticoDto, isArray: true, required: false })
    servicios?: ServicioDelDiagnosticoDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => RepuestoDelDiagnosticoDto)
    @ApiProperty({ type: () => RepuestoDelDiagnosticoDto, isArray: true, required: false })
    repuestos?: RepuestoDelDiagnosticoDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MAXIMO_LINEAS)
    @ValidateNested({ each: true })
    @Type(() => MecanicoDelDiagnosticoDto)
    @ApiProperty({ type: () => MecanicoDelDiagnosticoDto, isArray: true, required: false })
    mecanicos?: MecanicoDelDiagnosticoDto[];
}

/** Cuerpo de `PATCH /diagnosticos/:id/estado`: el único campo que ese endpoint acepta. */
export class CambiarEstadoDiagnosticoDto {
    @IsInt()
    @IsPositive()
    @ApiProperty({ type: Number, required: true })
    estadoDiagnosticoId: number;
}
