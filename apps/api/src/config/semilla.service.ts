import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Empleado } from '../modules/empleados/empleado.entity';
import { Permiso } from '../modules/permisos/permiso.entity';
import { PermisosService } from '../modules/permisos/permisos.service';
import { Rol } from '../modules/roles/rol.entity';
import { RolesService } from '../modules/roles/roles.service';
import { Usuario } from '../modules/usuarios/usuario.entity';
import { UsuariosService } from '../modules/usuarios/usuarios.service';
import { CATALOGO_PERMISOS } from './catalogo-permisos';
import { ROLES_SEMILLA } from './roles-semilla';

/**
 * Datos mínimos para poder entrar al sistema en una base recién creada con
 * `sql/01_TallerMecanico_Schema.sql`: los mismos que siembra el mock del front
 * (`apps/web/services/local/almacen.ts`).
 *
 * Nunca pisa datos existentes: permisos (#121-#136, T2) y roles (#35) se crean **por
 * nombre faltante**, así que un segundo arranque no toca los que ya están. Va por los
 * servicios y no por SQL directo para que los permisos queden en `PermisosXRoles` con
 * el mismo camino que usa la pantalla de roles.
 */
@Injectable()
export class SemillaService implements OnApplicationBootstrap {
    private readonly logger = new Logger(SemillaService.name);

    constructor(
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        @InjectRepository(Empleado) private readonly empleados: Repository<Empleado>,
        @InjectRepository(Permiso) private readonly permisos: Repository<Permiso>,
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
        private readonly permisosService: PermisosService,
        private readonly rolesService: RolesService,
        private readonly usuariosService: UsuariosService
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        // Los permisos van primero: los roles se crean asignándose los que ya existen.
        await this.sembrarPermisos();
        await this.sembrarRoles();
        await this.sembrarAdministrador();
    }

    /**
     * Los roles del criterio 5 de la #35 (RF-013), por **nombre faltante**.
     *
     * No es lo mismo que «sólo si la tabla está vacía», que es como se sembraba hasta la
     * #35: con esa salvaguarda, agregar nombres al arreglo no creaba ninguno en una base
     * que ya tenía los dos roles originales, y el criterio se cumplía en una base nueva y
     * no en la que estamos usando (trampa 1).
     *
     * Lo que sí se conserva es la otra mitad de la salvaguarda: al rol que **ya existe**
     * no se le toca nada, ni el nombre, ni el estado, ni los permisos. Cambiarle los
     * permisos a `Administrador` en un arranque rompería accesos que nadie pidió cambiar
     * (trampa 2).
     *
     * La comparación es por nombre sin distinguir mayúsculas, igual que la del
     * `LOWER(...)` de `sp_Roles_Insertar`: si no, el alta fallaría con el 50102 en vez de
     * saltearse el rol.
     */
    private async sembrarRoles(): Promise<void> {
        const existentes = new Set((await this.roles.find({ select: { nombre: true } })).map((rol) => rol.nombre.trim().toLowerCase()));
        const creados: string[] = [];

        for (const rol of ROLES_SEMILLA) {
            if (existentes.has(rol.nombre.trim().toLowerCase())) {
                continue;
            }

            // Por `sp_Roles_Insertar` (criterio 6): el servicio es el mismo camino que usa
            // la pantalla, y ese procedimiento rechaza la lista de permisos vacía (50105),
            // así que cada rol de `ROLES_SEMILLA` trae las suyas decididas.
            await this.rolesService.crear({ nombre: rol.nombre, descripcion: rol.descripcion, permisos: rol.permisos, activo: true });
            creados.push(rol.nombre);
        }

        if (creados.length > 0) {
            this.logger.log(`Semilla aplicada: roles ${creados.join(', ')}.`);
        }
    }

    /**
     * El empleado y la cuenta `admin/admin123` con la que se entra a una base recién
     * creada. Sigue condicionada a que no haya usuarios: la cuenta ya existente puede
     * tener otra contraseña y otros roles, y reponerla sería pisar datos.
     */
    private async sembrarAdministrador(): Promise<void> {
        if ((await this.usuarios.count()) > 0) {
            return;
        }

        const administrador = await this.roles.findOne({ where: { nombre: 'Administrador' } });

        if (!administrador) {
            this.logger.warn('No se pudo sembrar el usuario admin: no existe el rol Administrador.');
            return;
        }

        /*
         * `PuestoEmpleadoID` es FK obligatoria contra `PuestosEmpleados` (fase 2 de la alineación con
         * el esquema oficial del hosting): ya no es el texto libre `'Administración'`. `ASISTENTE_ADMIN`
         * es el código que ese catálogo trae sembrado desde el mismo esquema oficial.
         */
        const puesto: { PuestoEmpleadoID: number }[] = await this.empleados.manager.query(
            "SELECT PuestoEmpleadoID FROM dbo.PuestosEmpleados WHERE Codigo = 'ASISTENTE_ADMIN' AND Estado = 1"
        );

        if (puesto.length === 0) {
            this.logger.warn('No se pudo sembrar el usuario admin: no existe el puesto ASISTENTE_ADMIN.');
            return;
        }

        /*
         * `TipoIdentificacionID` es FK obligatoria contra `TiposIdentificaciones` (#198, mergeado a
         * `main` después de escrito este bloque): sin este catálogo sembrado (no lo siembra ninguna
         * semilla, es admin-CRUD puro), el alta del admin queda bloqueada en una base nueva. `CEDULA`
         * es persona física, lo mismo que ya usa `sp_Ventas_SembrarCatalogos` para el cliente de
         * contado — ver docs/DUDAS-121-136.md.
         */
        const tipoIdentificacion: { TipoIdentificacionID: number }[] = await this.empleados.manager.query(
            "SELECT TipoIdentificacionID FROM dbo.TiposIdentificaciones WHERE Codigo = 'CEDULA' AND Estado = 1"
        );

        if (tipoIdentificacion.length === 0) {
            this.logger.warn('No se pudo sembrar el usuario admin: no existe el tipo de identificación CEDULA.');
            return;
        }

        // `Usuarios.EmpleadoID` es NOT NULL: primero la persona, después la cuenta.
        const empleado = await this.empleados.save(
            this.empleados.create({
                identificacion: '000000000',
                tipoIdentificacionId: tipoIdentificacion[0].TipoIdentificacionID,
                nombre: 'Administrador',
                correo: 'admin@taller.local',
                puestoEmpleadoId: puesto[0].PuestoEmpleadoID,
                /*
                 * NOT NULL en el esquema oficial (`CH_Empleados_FechaContratacion`: no puede ser
                 * futura). Un día antes de hoy, no la fecha exacta: el servidor de base puede tener
                 * una zona horaria adelantada a la del proceso que corre esta semilla.
                 */
                fechaContratacion: new Date(Date.now() - 24 * 60 * 60 * 1000),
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

        this.logger.log('Semilla aplicada: empleado y usuario admin.');
    }

    /**
     * Catálogo de permisos (RF-014: mínimo 30), por **nombre faltante** (mismo criterio
     * que `sembrarRoles`, adoptado en el bloque #121-#136, T2 de `docs/DUDAS-121-136.md`).
     *
     * Antes de este cambio se saltaba entero si `Permisos` ya tenía alguna fila: en una
     * base viva, un permiso agregado al catálogo después del primer arranque nunca
     * llegaba solo, y había que insertarlo a mano como paso de despliegue (visto con
     * `auditoria/consultar` y `configuracion/administrar`). Por nombre faltante, cada
     * arranque revisa el catálogo y crea sólo lo que no está — sin tocar los permisos
     * que ya existen ni las asignaciones a rol que ya tengan.
     */
    private async sembrarPermisos(): Promise<void> {
        const existentes = new Set((await this.permisos.find({ select: { nombre: true } })).map((permiso) => permiso.nombre.trim().toLowerCase()));
        const creados: string[] = [];

        for (const permiso of CATALOGO_PERMISOS) {
            if (existentes.has(permiso.nombre.trim().toLowerCase())) {
                continue;
            }

            await this.permisosService.crear(permiso);
            creados.push(permiso.nombre);
        }

        if (creados.length > 0) {
            this.logger.log(`Semilla aplicada: permisos ${creados.join(', ')}.`);
        }
    }
}
