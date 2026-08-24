import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Tabla `Clientes` del schema oficial (`sql/01_TallerMecanico_Schema.sql`).
 *
 * Las propiedades van en español del dominio y el nombre real de la columna se declara
 * aparte, igual que en `Empleado`: el JSON que ve el front no cambia aunque la base use
 * PascalCase.
 *
 * La entidad existe para **leer**. Toda escritura pasa por los procedimientos de
 * `sql/procedimientos/clientes.sql` (criterio 6 de la #40): el ORM no emite INSERT,
 * UPDATE ni DELETE sobre esta tabla.
 */
@Entity({ name: 'Clientes' })
export class Cliente {
    @PrimaryGeneratedColumn({ name: 'ClienteID' })
    id!: number;

    /**
     * `'Fisico'` o `'Juridico'`, **sin tilde**: la tabla tiene un CHECK con esos dos
     * valores exactos. La etiqueta acentuada que ve el usuario es de la pantalla.
     */
    @Column({ name: 'TipoCliente', type: 'varchar', length: 10 })
    tipoCliente!: string;

    @Column({ name: 'Identificacion', type: 'varchar', length: 20 })
    identificacion!: string;

    @Column({ name: 'Nombre', type: 'varchar', length: 150 })
    nombre!: string;

    @Column({ name: 'Telefono', type: 'varchar', length: 20, nullable: true })
    telefono?: string | null;

    @Column({ name: 'Correo', type: 'varchar', length: 100, nullable: true })
    correo?: string | null;

    @Column({ name: 'Direccion', type: 'varchar', length: 200, nullable: true })
    direccion?: string | null;

    @Column({ name: 'Estado', type: 'bit', default: true })
    activo?: boolean;

    /** La pone el DEFAULT de la tabla, no la API. Sólo lectura. */
    @Column({ name: 'FechaRegistro', type: 'datetime2' })
    fechaRegistro!: Date;
}
