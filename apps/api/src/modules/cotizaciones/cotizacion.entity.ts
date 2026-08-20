import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * `Cotizacion` — en singular, así se llama la tabla en el esquema oficial (`sql/`), a diferencia de
 * `Diagnosticos` o `Recepciones`. No se renombra: el esquema no es nuestro.
 *
 * La entidad existe para que TypeORM conozca la tabla; **el módulo no la usa para escribir**. Todos
 * los INSERT y UPDATE pasan por los procedimientos de `sql/procedimientos/cotizaciones.sql`
 * (criterio 6), y las lecturas también, porque devuelven las líneas anidadas como JSON.
 */
@Entity('Cotizacion')
export class Cotizacion {
    @PrimaryGeneratedColumn({ name: 'CotizacionID' })
    id!: number;

    @Column({ name: 'CodigoCotizacion', length: 20 })
    codigo!: string;

    @Column({ name: 'DiagnosticoID' })
    diagnosticoId!: number;

    @Column({ name: 'EstadoCotizacionID' })
    estadoCotizacionId!: number;
}
