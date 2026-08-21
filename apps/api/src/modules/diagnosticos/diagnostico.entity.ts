import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Tabla `Diagnosticos` del schema oficial.
 *
 * Existe para la metadata de TypeORM; todo pasa por
 * `sql/procedimientos/diagnosticos.sql`.
 *
 * **El diagnóstico llega al vehículo por la recepción**, no directo: `RecepcionID` es su única
 * relación con el cliente y el auto. Lo descubrió el #43 y lo usa el #47.
 */
@Entity({ name: 'Diagnosticos' })
export class Diagnostico {
    @PrimaryGeneratedColumn({ name: 'DiagnosticoID' })
    id: number;

    @Column({ name: 'RecepcionID', type: 'int' })
    recepcionId: number;

    @Column({ name: 'EmpleadoResponsableID', type: 'int' })
    empleadoResponsableId: number;

    @Column({ name: 'FechaHora', type: 'datetime2' })
    fechaHora: Date;

    @Column({ name: 'ProblemasEncontrados', type: 'varchar', length: 1000, nullable: true })
    problemasEncontrados: string | null;

    @Column({ name: 'PruebasRealizadas', type: 'varchar', length: 1000, nullable: true })
    pruebasRealizadas: string | null;

    @Column({ name: 'PosiblesCausas', type: 'varchar', length: 1000, nullable: true })
    posiblesCausas: string | null;

    @Column({ name: 'Recomendaciones', type: 'varchar', length: 1000, nullable: true })
    recomendaciones: string | null;

    @Column({ name: 'ManoObraEstimadaHoras', type: 'decimal', nullable: true })
    manoObraEstimadaHoras: number | null;

    /** Texto: `'1 día'`, `'2 a 3 horas'`. No un número de minutos. */
    @Column({ name: 'TiempoEstimadoReparacion', type: 'varchar', length: 50, nullable: true })
    tiempoEstimadoReparacion: string | null;

    /**
     * **La única columna de dinero del diagnóstico.** Los precios por línea no existen —
     * `ServiciosXDiagnosticos` y `RepuestosXDiagnosticos` no los tienen— porque el esquema los pone
     * en la cotización (#60). Esto es un estimado.
     */
    @Column({ name: 'CostoEstimado', type: 'decimal', nullable: true })
    costoEstimado: number | null;

    @Column({ name: 'EstadoDiagnosticoID', type: 'int' })
    estadoDiagnosticoId: number;
}
