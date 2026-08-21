/*
 * `PartialType` de **@nestjs/swagger** y no de `@nestjs/mapped-types`: el de swagger hace lo
 * mismo con los validadores **y además hereda la documentación** del DTO de alta. Con el otro,
 * este DTO aparecía en la página de la API como un objeto sin ningún campo.
 */
import { PartialType } from '@nestjs/swagger';
import { CrearUsuarioDto } from './crear-usuario.dto';

/** Todos los campos opcionales: omitir `contrasenia` deja la actual sin cambios. */
export class ActualizarUsuarioDto extends PartialType(CrearUsuarioDto) {}
