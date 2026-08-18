import { Column, Entity, ManyToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Rol } from '../roles/rol.entity';

/**
 * Tabla `Permisos` del schema oficial. El catálogo completo (mínimo 30 permisos,
 * RF-014) y su pantalla de administración son la issue #22; acá sólo se mapea la
 * tabla para poder resolver los permisos de un rol vía `PermisosXRoles`.
 *
 * `Nombre` guarda la clave con formato `modulo/accion` (`usuarios/editar`), que es
 * exactamente lo que consume `apps/web/data/pantallas.ts`.
 */
@Entity({ name: 'Permisos' })
export class Permiso {
    @PrimaryGeneratedColumn({ name: 'PermisoID' })
    id: number;

    @Column({ name: 'Nombre', type: 'varchar', length: 100 })
    nombre: string;

    @Column({ name: 'Descripcion', type: 'varchar', length: 200, nullable: true })
    descripcion: string | null;

    @Column({ name: 'Modulo', type: 'varchar', length: 100, nullable: true })
    modulo: string | null;

    @Column({ name: 'Estado', type: 'bit', default: true })
    activo: boolean;

    @ManyToMany(() => Rol, (rol) => rol.permisos)
    roles: Rol[];
}
