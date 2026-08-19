import { Column, CreateDateColumn, Entity, JoinColumn, JoinTable, ManyToMany, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Empleado } from '../empleados/empleado.entity';
import { Rol } from '../roles/rol.entity';

/**
 * Tabla `Usuarios` del schema oficial. Diferencias con la versión anterior:
 *
 * - No hay columna de nombre: la persona vive en `Empleados.Nombre` (`EmpleadoID` es
 *   `NOT NULL`), así que todo usuario necesita un empleado asociado.
 * - La contraseña es `ContraseniaHash` + `Sal`, y `Sal` es `VARBINARY(64) NOT NULL`.
 * - El rol no es una columna: la relación está en `RolesXUsuarios` (N:M), y desde la
 *   #24 la UI asigna uno o varios roles (RF-009).
 *
 * La relación se declara para poder LEERLA (`relations: { roles: true }`). Escribirla
 * es tarea de `sp_RolesXUsuarios_Asignar`: nunca hay que llamar a `save()` con `roles`
 * cargado, porque TypeORM sincroniza `RolesXUsuarios` por su cuenta y la escritura
 * dejaría de pasar por el procedimiento (criterio 6 de la #24).
 */
@Entity({ name: 'Usuarios' })
export class Usuario {
    @PrimaryGeneratedColumn({ name: 'UsuarioID' })
    id: number;

    @Column({ name: 'NombreUsuario', type: 'varchar', length: 50 })
    usuario: string;

    @Column({ name: 'Correo', type: 'varchar', length: 100, nullable: true })
    correo: string | null;

    /**
     * Hash bcrypt, nunca la contraseña en claro.
     * `select: false` la excluye de toda consulta salvo que se pida explícitamente,
     * así ningún endpoint la devuelve por descuido.
     */
    @Column({ name: 'ContraseniaHash', type: 'varchar', length: 256, select: false })
    contrasenia: string;

    /**
     * `Sal` es `NOT NULL` en el schema. bcrypt ya lleva la sal dentro del hash, así
     * que se guarda ese mismo prefijo (`$2a$10$....`, 29 caracteres) como bytes para
     * satisfacer la columna sin inventar un segundo mecanismo de sal.
     */
    @Column({ name: 'Sal', type: 'varbinary', length: 64, select: false })
    sal: Buffer;

    @Column({ name: 'Estado', type: 'bit', default: true })
    activo: boolean;

    @CreateDateColumn({ name: 'FechaCreacion', type: 'datetime2' })
    fechaCreacion: Date;

    @Column({ name: 'UltimoAcceso', type: 'datetime2', nullable: true })
    ultimoAcceso: Date | null;

    @Column({ name: 'IntentosFallidos', type: 'int', default: 0 })
    intentosFallidos: number;

    @Column({ name: 'BloqueadoHasta', type: 'datetime2', nullable: true })
    bloqueadoHasta: Date | null;

    @Column({ name: 'EmpleadoID', type: 'int' })
    empleadoId: number;

    // SQL Server no acepta RESTRICT; NO ACTION es su equivalente.
    @ManyToOne(() => Empleado, (empleado) => empleado.usuarios, { onDelete: 'NO ACTION' })
    @JoinColumn({ name: 'EmpleadoID' })
    empleado: Empleado;

    @ManyToMany(() => Rol, (rol) => rol.usuarios)
    @JoinTable({
        name: 'RolesXUsuarios',
        joinColumn: { name: 'UsuarioID', referencedColumnName: 'id' },
        inverseJoinColumn: { name: 'RolID', referencedColumnName: 'id' }
    })
    roles: Rol[];
}
