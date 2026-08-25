import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'CategoriasProductos' })
export class CategoriaProducto {
	@PrimaryGeneratedColumn({ name: 'CategoriaProductoID' })
	id!: number;

	@Column({ name: 'Nombre', type: 'varchar', length: 100 })
	nombre!: string;

	@Column({ name: 'Estado', type: 'bit', default: true })
	estado!: boolean;
}