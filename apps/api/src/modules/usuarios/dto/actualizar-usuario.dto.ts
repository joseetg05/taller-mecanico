import { PartialType } from '@nestjs/mapped-types';
import { CrearUsuarioDto } from './crear-usuario.dto';

/** Todos los campos opcionales: omitir `contrasenia` deja la actual sin cambios. */
export class ActualizarUsuarioDto extends PartialType(CrearUsuarioDto) {}
