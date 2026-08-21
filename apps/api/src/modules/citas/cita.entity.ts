import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Tabla `Citas` del schema oficial.
 *
 * Existe para que TypeORM tenga la metadata de la tabla; **no se usa para leer ni escribir**:
 * todo pasa por `sql/procedimientos/citas.sql`, que además resuelve seis nombres por fila con
 * sus `JOIN`.
 */
@Entity({ name: 'Citas' })
export class Cita {
    @PrimaryGeneratedColumn({ name: 'CitaID' })
    id: number;

    /**
     * El consecutivo legible (RF-074). **Lo genera el procedimiento**, no la API: dos altas
     * simultáneas que lo calcularan en JavaScript sacarían el mismo número.
     */
    @Column({ name: 'CodigoCita', type: 'varchar', length: 20 })
    codigo: string;

    @Column({ name: 'ClienteID', type: 'int' })
    clienteId: number;

    @Column({ name: 'VehiculoID', type: 'int' })
    vehiculoId: number;

    @Column({ name: 'ServicioID', type: 'int' })
    servicioId: number;

    @Column({ name: 'EmpleadoAsignadoID', type: 'int' })
    empleadoAsignadoId: number;

    @Column({ name: 'FechaHora', type: 'datetime2' })
    fechaHora: Date;

    /**
     * Admite NULL en la tabla, pero la API la exige (§2.d del #49): el #51 la necesita para
     * calcular solapamientos, y con `NULL` su criterio 1 quedaría a medias sin que se note.
     */
    @Column({ name: 'DuracionEstimadaMin', type: 'int', nullable: true })
    duracionEstimadaMin: number | null;

    @Column({ name: 'EstadoCitaID', type: 'int' })
    estadoCitaId: number;

    @Column({ name: 'Observaciones', type: 'varchar', length: 300, nullable: true })
    observaciones: string | null;
}
