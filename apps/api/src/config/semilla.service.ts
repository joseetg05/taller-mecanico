import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Empleado } from '../modules/empleados/empleado.entity';
import { Permiso } from '../modules/permisos/permiso.entity';
import { PermisosService } from '../modules/permisos/permisos.service';
import { Rol } from '../modules/roles/rol.entity';
import { RolesService } from '../modules/roles/roles.service';
import { UsuariosService } from '../modules/usuarios/usuarios.service';
import { CATALOGO_PERMISOS } from './catalogo-permisos';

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
        @InjectRepository(Permiso) private readonly permisos: Repository<Permiso>,
        private readonly permisosService: PermisosService,
        private readonly rolesService: RolesService,
        private readonly usuariosService: UsuariosService
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        // Los permisos van primero: los roles se crean asignándose los que ya existen.
        await this.sembrarPermisos();

        if ((await this.roles.count()) > 0) {
            return;
        }

        // Acceso total es el catálogo completo: si mañana se agrega un permiso, el rol
        // Administrador de una base nueva lo tiene sin tocar esta lista.
        const administrador = await this.rolesService.crear({
            nombre: 'Administrador',
            descripcion: 'Acceso total al sistema',
            permisos: CATALOGO_PERMISOS.map((permiso) => permiso.nombre),
            activo: true
        });

        await this.rolesService.crear({
            nombre: 'Operador',
            descripcion: 'Consulta de usuarios, sin edición',
            permisos: ['inicio/consultar', 'usuarios/consultar'],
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
            rolesIds: [administrador.id],
            activo: true
        });

        this.logger.log('Semilla aplicada: empleado y usuario admin, roles Administrador y Operador.');
    }

    /**
     * Catálogo de permisos (RF-014: mínimo 30). Se siembra por su propio servicio,
     * así que las altas pasan por `sp_Permisos_Insertar` igual que las de la pantalla.
     * Sólo corre con la tabla vacía: nunca pisa un catálogo ya administrado.
     */
    private async sembrarPermisos(): Promise<void> {
        if ((await this.permisos.count()) > 0) {
            return;
        }

        for (const permiso of CATALOGO_PERMISOS) {
            await this.permisosService.crear(permiso);
        }

        this.logger.log(`Semilla aplicada: ${CATALOGO_PERMISOS.length} permisos del catálogo.`);
    }
}
