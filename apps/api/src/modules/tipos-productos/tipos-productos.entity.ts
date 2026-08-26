import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'TiposProductos' })
export class TipoProducto {
	@PrimaryGeneratedColumn({ name: 'TipoProductoID' })
	id!: number;

	@Column({ name: 'Nombre', type: 'varchar', length: 100 })
	nombre!: string;

	@Column({ name: 'Estado', type: 'bit', default: true })
	estado!: boolean;
}
