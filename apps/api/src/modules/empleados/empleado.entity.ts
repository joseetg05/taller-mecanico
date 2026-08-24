import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Usuario } from '../usuarios/usuario.entity';

/**
 * Tabla `Empleados` del schema oficial (`sql/01_TallerMecanico_Schema.sql`).
 *
 * Las propiedades van en español del dominio y el nombre real de la columna se
 * declara aparte: el JSON que ve el front no cambia aunque la base use PascalCase.
 */
@Entity({ name: 'Empleados' })
export class Empleado {
    @PrimaryGeneratedColumn({ name: 'EmpleadoID' })
    id: number;

    @Column({ name: 'Identificacion', type: 'varchar', length: 20 })
    identificacion: string;

    /**
     * FK contra `TiposIdentificaciones` (#198, mergeado a `main` después de escrito este módulo):
     * la columna existe en el esquema oficial desde entonces, pero esta entidad nunca se actualizó
     * — cualquier alta rompía con un 515 crudo (`TipoIdentificacionID` no admite `NULL`). Cerrado en
     * el cierre del bloque #121-#136, ver `docs/DUDAS-121-136.md`.
     */
    @Column({ name: 'TipoIdentificacionID', type: 'int' })
    tipoIdentificacionId: number;

    @Column({ name: 'Nombre', type: 'varchar', length: 150 })
    nombre: string;

    @Column({ name: 'Telefono', type: 'varchar', length: 20, nullable: true })
    telefono: string | null;

    @Column({ name: 'Correo', type: 'varchar', length: 100, nullable: true })
    correo: string | null;

    @Column({ name: 'Direccion', type: 'varchar', length: 200, nullable: true })
    direccion: string | null;

    @Column({ name: 'FechaContratacion', type: 'date' })
    fechaContratacion: Date;

    @Column({ name: 'PuestoEmpleadoID', type: 'int' })
    puestoEmpleadoId: number;

    @Column({ name: 'EstadoLaboral', type: 'bit', default: true })
    activo: boolean;

    @OneToMany(() => Usuario, (usuario) => usuario.empleado)
    usuarios: Usuario[];
}
