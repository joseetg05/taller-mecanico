import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'PuestosEmpleados' })
export class PuestoEmpleado {
	@PrimaryGeneratedColumn({ name: 'PuestoEmpleadoID' })
	id!: number;

	@Column({ name: 'Codigo', type: 'varchar', length: 30 })
	codigo!: string;

	@Column({ name: 'Nombre', type: 'varchar', length: 100 })
	nombre!: string;

	@Column({ name: 'Estado', type: 'bit', default: true })
	estado!: boolean;
}
