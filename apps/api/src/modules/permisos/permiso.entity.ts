import { Column, Entity, ManyToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Rol } from '../roles/rol.entity';

/**
 * Tabla `Permisos` del schema oficial: el catálogo de acciones que puede otorgar un rol.
 *
 * `Nombre` guarda la clave con formato `modulo/accion` (`usuarios/modificar`), que es
 * exactamente lo que consume `apps/web/data/permisos.ts` y lo que viaja en
 * `permisos: string[]` al asignárselo a un rol.
 */
@Entity({ name: 'Permisos' })
export class Permiso {
    @PrimaryGeneratedColumn({ name: 'PermisoID' })
    id: number;

    @Column({ name: 'Nombre', type: 'varchar', length: 100 })
    nombre: string;

    @Column({ name: 'Descripcion', type: 'varchar', length: 200, nullable: true })
    descripcion: string | null;

    @Column({ name: 'ModuloRuta', type: 'varchar', length: 100, nullable: true })
    modulo: string | null;

    @Column({ name: 'Estado', type: 'bit', default: true })
    activo: boolean;

    @ManyToMany(() => Rol, (rol) => rol.permisos)
    roles: Rol[];
}
