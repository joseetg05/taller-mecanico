import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'MarcasProductos' })
export class MarcaProducto {
	@PrimaryGeneratedColumn({ name: 'MarcaProductoID' })
	id!: number;

	@Column({ name: 'Nombre', type: 'varchar', length: 100 })
	nombre!: string;

	@Column({ name: 'Estado', type: 'bit', default: true })
	estado!: boolean;
}
