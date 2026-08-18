import { Column, Entity, JoinTable, ManyToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Permiso } from '../permisos/permiso.entity';
import { Usuario } from '../usuarios/usuario.entity';

/**
 * Tabla `Roles` del schema oficial: `RolID`, `Nombre`, `Descripcion`, `Estado`.
 *
 * El campo de texto `pantallas` que tenía la versión anterior NO existe en la base.
 * Los permisos viven en `PermisosXRoles`; el CSV que sigue consumiendo el front se
 * arma en el servicio a partir de `permisos` (ver `RolesService`). La pantalla que
 * los administra de verdad es la issue #23.
 */
@Entity({ name: 'Roles' })
export class Rol {
    @PrimaryGeneratedColumn({ name: 'RolID' })
    id: number;

    @Column({ name: 'Nombre', type: 'varchar', length: 100 })
    nombre: string;

    @Column({ name: 'Descripcion', type: 'varchar', length: 200, nullable: true })
    descripcion: string | null;

    @Column({ name: 'Estado', type: 'bit', default: true })
    activo: boolean;

    @ManyToMany(() => Permiso, (permiso) => permiso.roles)
    @JoinTable({
        name: 'PermisosXRoles',
        joinColumn: { name: 'RolID', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'PermisoID', referencedColumnName: 'id' }
    })
    permisos: Permiso[];

    @ManyToMany(() => Usuario, (usuario) => usuario.roles)
    usuarios: Usuario[];
}
