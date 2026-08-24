import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
/**
 * Tabla 'TiposIdentificaciones' del schema oficial: el catalogo que se elige para
 * asignar los tipos de identificación que posee por ejemplo un empleado, cliente o proveedor
 *
 */

@Entity({name: 'TiposIdentificaciones'})
export class TipoIdentificacion {
    @PrimaryGeneratedColumn({ name: 'TipoIdentificacionID'})
    ID!: number;

    @Column({name: 'Codigo', type: 'varchar', length: 30 })
    codigo!: string;

    @Column({name: 'Nombre', type: 'varchar', length: 100})
    nombre!: string;

    @Column({name: 'Estado', type: 'bit', default: true})
    estado!: boolean;
}