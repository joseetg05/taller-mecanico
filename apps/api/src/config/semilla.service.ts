import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Empleado } from '../modules/empleados/empleado.entity';
import { Rol } from '../modules/roles/rol.entity';
import { RolesService } from '../modules/roles/roles.service';
import { UsuariosService } from '../modules/usuarios/usuarios.service';

/**
 * Datos mínimos para poder entrar al sistema en una base recién creada con
 * `sql/01_TallerMecanico_Schema.sql`: los mismos que siembra el mock del front
 * (`apps/web/services/local/almacen.ts`).
 *
 * Sólo corre si no hay roles cargados, así que nunca pisa datos existentes. Va por
 * los servicios y no por SQL directo para que los permisos queden en `PermisosXRoles`
 * con el mismo camino que usa la pantalla de roles.
 */
@Injectable()
export class SemillaService implements OnApplicationBootstrap {
    private readonly logger = new Logger(SemillaService.name);

    constructor(
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Empleado) private readonly empleados: Repository<Empleado>,
        private readonly rolesService: RolesService,
        private readonly usuariosService: UsuariosService
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        if ((await this.roles.count()) > 0) {
            return;
        }

        const administrador = await this.rolesService.crear({
            nombre: 'Administrador',
            descripcion: 'Acceso total al sistema',
            pantallas: 'inicio/ver,usuarios/ver,usuarios/editar,roles/ver,roles/editar',
            activo: true
        });

        await this.rolesService.crear({
            nombre: 'Operador',
            descripcion: 'Consulta de usuarios, sin edición',
            pantallas: 'inicio/ver,usuarios/ver',
            activo: true
        });

        // `Usuarios.EmpleadoID` es NOT NULL: primero la persona, después la cuenta.
        const empleado = await this.empleados.save(
            this.empleados.create({
                identificacion: '000000000',
                nombre: 'Administrador',
                correo: 'admin@taller.local',
                puesto: 'Administración',
                activo: true
            })
        );

        await this.usuariosService.crear({
            usuario: 'admin',
            correo: 'admin@taller.local',
            contrasenia: 'admin123',
            empleadoId: empleado.id,
            rolId: administrador.id,
            activo: true
        });

        this.logger.log('Semilla aplicada: empleado y usuario admin, roles Administrador y Operador.');
    }
}
