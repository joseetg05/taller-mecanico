import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TiposProductosController } from './tipos-productos.controller';
import { TiposProductosService } from './tipos-productos.service';
import { TipoProducto } from './tipos-productos.entity';

@Module({
	imports: [TypeOrmModule.forFeature([TipoProducto])],
	controllers: [TiposProductosController],
	providers: [TiposProductosService],
	exports: [TiposProductosService]
})
export class TiposProductosModule {}
