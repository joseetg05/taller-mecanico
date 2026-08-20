import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Tabla `Recepciones` del schema oficial.
 *
 * Existe para que TypeORM tenga la metadata; **no se usa para leer ni escribir**: todo pasa por
 * `sql/procedimientos/recepciones.sql`, que además resuelve los nombres y anida accesorios y
 * daños como JSON.
 */
@Entity({ name: 'Recepciones' })
export class Recepcion {
    @PrimaryGeneratedColumn({ name: 'RecepcionID' })
    id: number;

    /** El consecutivo legible (RF-074). Lo genera el procedimiento, con el patrón del #49. */
    @Column({ name: 'CodigoRecepcion', type: 'varchar', length: 20 })
    codigo: string;

    @Column({ name: 'ClienteID', type: 'int' })
    clienteId: number;

    @Column({ name: 'VehiculoID', type: 'int' })
    vehiculoId: number;

    @Column({ name: 'FechaHoraIngreso', type: 'datetime2' })
    fechaHoraIngreso: Date;

    /**
     * **Esta columna es la serie histórica de kilometraje** que el #47 buscó y no encontró como
     * tabla dedicada: `Vehiculos.KilometrajeActual` se sobrescribe, y esto no.
     */
    @Column({ name: 'KilometrajeActual', type: 'int', nullable: true })
    kilometrajeActual: number | null;

    /** «Nivel aproximado»: texto, no número. `'1/2'`, `'Reserva'`. */
    @Column({ name: 'NivelCombustible', type: 'varchar', length: 20, nullable: true })
    nivelCombustible: string | null;

    @Column({ name: 'MotivoVisita', type: 'varchar', length: 200, nullable: true })
    motivoVisita: string | null;

    @Column({ name: 'DescripcionProblema', type: 'varchar', length: 500, nullable: true })
    descripcionProblema: string | null;

    @Column({ name: 'EmpleadoRecibeID', type: 'int' })
    empleadoRecibeId: number;

    @Column({ name: 'FechaEstimadaEntrega', type: 'datetime2', nullable: true })
    fechaEstimadaEntrega: Date | null;

    @Column({ name: 'Observaciones', type: 'varchar', length: 500, nullable: true })
    observaciones: string | null;
}
