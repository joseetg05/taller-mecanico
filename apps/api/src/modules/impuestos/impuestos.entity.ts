import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'Impuestos' })
export class Impuesto {
	@PrimaryGeneratedColumn({ name: 'ImpuestoID' })
	id!: number;

	@Column({ name: 'Nombre', type: 'varchar', length: 100 })
	nombre!: string;

	@Column({ name: 'Porcentaje', type: 'decimal', precision: 5, scale: 2 })
	porcentaje!: number;

	@Column({ name: 'Estado', type: 'bit', default: true })
	estado!: boolean;
}
