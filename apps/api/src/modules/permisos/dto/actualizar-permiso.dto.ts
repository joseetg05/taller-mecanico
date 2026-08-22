/*
 * `PartialType` de **@nestjs/swagger** y no de `@nestjs/mapped-types`: el de swagger hace lo
 * mismo con los validadores **y además hereda la documentación** del DTO de alta. Con el otro,
 * este DTO aparecía en la página de la API como un objeto sin ningún campo.
 */
import { PartialType } from '@nestjs/swagger';
import { CrearPermisoDto } from './crear-permiso.dto';

export class ActualizarPermisoDto extends PartialType(CrearPermisoDto) {}
