import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MarcasProductosController } from './marcas-productos.controller';
import { MarcasProductosService } from './marcas-productos.service';
import { MarcaProducto } from './marcas-productos.entity';

@Module({
	imports: [TypeOrmModule.forFeature([MarcaProducto])],
	controllers: [MarcasProductosController],
	providers: [MarcasProductosService],
	exports: [MarcasProductosService]
})
export class MarcasProductosModule {}
