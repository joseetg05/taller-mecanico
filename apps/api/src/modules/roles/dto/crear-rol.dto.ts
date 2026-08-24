import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { MENSAJE_NOMBRE_REQUERIDO, MENSAJE_SIN_PERMISOS } from '../mensajes';
import { SinEtiquetas } from '../../../common/validadores/sin-etiquetas.decorator';

export class CrearRolDto {
    @IsString()
    // Criterio 2 de la #35: el mismo literal que muestra el diálogo, así que un POST
    // hecho a mano recibe el texto del criterio y no una variante interna.
    @IsNotEmpty({ message: MENSAJE_NOMBRE_REQUERIDO })
    @MaxLength(60)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    nombre: string;

    @IsString()
    @IsNotEmpty({ message: 'La descripción es obligatoria.' })
    @MaxLength(200)
    @SinEtiquetas()
    @ApiProperty({ type: String, required: true })
    descripcion: string;

    /**
     * Nombres del catálogo tal cual están en `Permisos.Nombre`:
     * `['usuarios/consultar', 'citas/cancelar']`.
     *
     * El tope de 100 claves acompaña al `VARCHAR(4000)` con el que el SP recibe el
     * CSV: un payload más grande no cabría y se rechaza acá, no en la base.
     */
    @IsArray()
    @ArrayNotEmpty({ message: MENSAJE_SIN_PERMISOS })
    @ArrayMaxSize(100)
    @IsString({ each: true })
    @MaxLength(100, { each: true })
    @ApiProperty({ type: String, isArray: true, required: true, description: 'Nombres del catálogo tal cual están en `Permisos.Nombre`: `[\'usuarios/consultar\', \'citas/cancelar\']`. El tope de 100 claves acompaña al `VARCHAR(4000)` con el que el SP recibe el CSV: un payload más grande no cabría y se rechaza acá, no en la base.' })
    permisos: string[];

    @IsOptional()
    @IsBoolean()
    @ApiProperty({ type: Boolean, required: false })
    activo?: boolean;
}
