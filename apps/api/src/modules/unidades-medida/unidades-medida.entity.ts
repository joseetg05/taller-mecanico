import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'UnidadesMedida' })
export class UnidadMedida {
	@PrimaryGeneratedColumn({ name: 'UnidadMedidaID' })
	id!: number;

	@Column({ name: 'Nombre', type: 'varchar', length: 100 })
	nombre!: string;

	@Column({ name: 'Abreviatura', type: 'varchar', length: 5 })
	abreviatura!: string;

	@Column({ name: 'Estado', type: 'bit', default: true })
	estado!: boolean;
}