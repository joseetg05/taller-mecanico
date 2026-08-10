import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Rol } from '../roles/rol.entity';

@Entity({ name: 'usuarios' })
export class Usuario {
    @PrimaryGeneratedColumn()
    id: number;

    @Index('UQ_usuarios_usuario', { unique: true })
    @Column({ type: 'nvarchar', length: 60 })
    usuario: string;

    @Column({ type: 'nvarchar', length: 120 })
    nombre: string;

    @Column({ type: 'nvarchar', length: 160 })
    correo: string;

    /**
     * Hash bcrypt, nunca la contraseña en claro.
     * `select: false` la excluye de toda consulta salvo que se pida explícitamente,
     * así ningún endpoint la devuelve por descuido.
     */
    @Column({ type: 'nvarchar', length: 100, select: false })
    contrasenia: string;

    @Column({ type: 'int' })
    rolId: number;

    // SQL Server no acepta RESTRICT; NO ACTION es su equivalente: impide borrar
    // un rol que tenga usuarios.
    @ManyToOne(() => Rol, (rol) => rol.usuarios, { onDelete: 'NO ACTION', eager: false })
    @JoinColumn({ name: 'rolId' })
    rol: Rol;

    @Column({ type: 'bit', default: true })
    activo: boolean;
}
