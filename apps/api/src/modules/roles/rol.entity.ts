import { Column, Entity, Index, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Usuario } from '../usuarios/usuario.entity';

@Entity({ name: 'roles' })
export class Rol {
    @PrimaryGeneratedColumn()
    id: number;

    /** Único: es lo que identifica al rol para el usuario final. */
    @Index('UQ_roles_nombre', { unique: true })
    @Column({ type: 'nvarchar', length: 60 })
    nombre: string;

    @Column({ type: 'nvarchar', length: 200 })
    descripcion: string;

    /**
     * Permisos en un solo campo separado por coma: `usuarios/ver,usuarios/editar`.
     * El catálogo y los helpers viven en `apps/web/data/pantallas.ts`.
     */
    @Column({ type: 'nvarchar', length: 1000, default: '' })
    pantallas: string;

    @Column({ type: 'bit', default: true })
    activo: boolean;

    @OneToMany(() => Usuario, (usuario) => usuario.rol)
    usuarios: Usuario[];
}
