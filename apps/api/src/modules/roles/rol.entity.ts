import { Column, Entity, JoinTable, ManyToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Permiso } from '../permisos/permiso.entity';
import { Usuario } from '../usuarios/usuario.entity';

/**
 * Tabla `Roles` del schema oficial: `RolID`, `Nombre`, `Descripcion`, `Estado`.
 *
 * El campo de texto `pantallas` que tenía la versión anterior NO existe en la base ni
 * en el contrato: los permisos viven en `PermisosXRoles` y el servicio los expone como
 * `permisos: string[]` (ver `RolesService`).
 *
 * La relación se declara para poder LEERLA (`listar()` la trae en una sola consulta).
 * Las escrituras no pasan por ella: van por `sp_PermisosXRoles_Asignar`.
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
