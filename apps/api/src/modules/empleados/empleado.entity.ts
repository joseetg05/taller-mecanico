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

    @Column({ name: 'Nombre', type: 'varchar', length: 150 })
    nombre: string;

    @Column({ name: 'Telefono', type: 'varchar', length: 20, nullable: true })
    telefono: string | null;

    @Column({ name: 'Correo', type: 'varchar', length: 100, nullable: true })
    correo: string | null;

    @Column({ name: 'Direccion', type: 'varchar', length: 200, nullable: true })
    direccion: string | null;

    @Column({ name: 'FechaContratacion', type: 'date', nullable: true })
    fechaContratacion: Date | null;

    @Column({ name: 'Puesto', type: 'varchar', length: 50, nullable: true })
    puesto: string | null;

    @Column({ name: 'Especialidad', type: 'varchar', length: 100, nullable: true })
    especialidad: string | null;

    @Column({ name: 'EstadoLaboral', type: 'bit', default: true })
    activo: boolean;

    @OneToMany(() => Usuario, (usuario) => usuario.empleado)
    usuarios: Usuario[];
}
