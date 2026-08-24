import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * La entidad existe para que TypeORM conozca la tabla; **el módulo no la usa para escribir**. Todos
 * los INSERT pasan por `sp_OrdenesTrabajo_Insertar` (criterio 6), que además es **el único
 * procedimiento del proyecto que inserta órdenes**: el #63 lo llama en vez de escribir el suyo.
 */
@Entity('OrdenesTrabajo')
export class OrdenTrabajo {
    @PrimaryGeneratedColumn({ name: 'OrdenTrabajoID' })
    id!: number;

    @Column({ name: 'CodigoOrdenTrabajo', length: 20 })
    codigo!: string;

    /** `NOT NULL` en la base — ver `mensajes.ts`. */
    @Column({ name: 'CotizacionID' })
    cotizacionId!: number;

    @Column({ name: 'VehiculoID' })
    vehiculoId!: number;

    /** La columna se llama `EstadoOrdenTrabajoID`; la llave del catálogo, `EstadoOrdenTrabajoID`. */
    @Column({ name: 'EstadoOrdenTrabajoID' })
    estadoOrdenId!: number;
}
