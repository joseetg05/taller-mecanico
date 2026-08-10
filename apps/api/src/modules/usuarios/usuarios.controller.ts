import { Controller } from '@nestjs/common';
import { UsuariosService } from './usuarios.service';

/** Endpoints de usuarios. TODO (#10): GET / GET :id / POST / PATCH :id / DELETE :id. */
@Controller('usuarios')
export class UsuariosController {
    constructor(private readonly usuariosService: UsuariosService) {}
}
