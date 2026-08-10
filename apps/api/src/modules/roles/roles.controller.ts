import { Controller } from '@nestjs/common';
import { RolesService } from './roles.service';

/** Endpoints de roles. TODO (#10): GET / GET :id / POST / PATCH :id / DELETE :id. */
@Controller('roles')
export class RolesController {
    constructor(private readonly rolesService: RolesService) {}
}
