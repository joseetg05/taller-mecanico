import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriasProductosController } from './categorias-productos.controller';
import { CategoriasProductosService } from './categorias-productos.service';
import { CategoriaProducto } from './categorias-productos.entity';

@Module({
	imports: [TypeOrmModule.forFeature([CategoriaProducto])],
	controllers: [CategoriasProductosController],
	providers: [CategoriasProductosService],
	exports: [CategoriasProductosService]
})
export class CategoriasProductosModule {}