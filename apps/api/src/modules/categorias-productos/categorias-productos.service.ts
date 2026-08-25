import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarCategoriaProductoDto } from './dto/actualizar-categorias-productos.dto';
import { CrearCategoriaProductoDto } from './dto/crear-categorias-productos.dto';
import { MENSAJE_CATEGORIA_EN_USO, MENSAJE_CATEGORIA_INEXISTENTE } from './mensajes';

export interface CategoriaProductoRespuesta {
	id: number;
	nombre: string;
	activo: boolean;
}

interface FilaCategoriaProducto {
	ID: number;
	Nombre: string;
	Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
	const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

	return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class CategoriasProductosService {
	constructor(private readonly dataSource: DataSource) {}

	private deFila(fila: FilaCategoriaProducto): CategoriaProductoRespuesta {
		return {
			id: fila.ID,
			nombre: fila.Nombre,
			activo: Boolean(fila.Estado)
		};
	}

	async listar(): Promise<CategoriaProductoRespuesta[]> {
		const filas = await this.ejecutar<FilaCategoriaProducto[]>('EXEC sp_CategoriasProductos_Listar @0', [null]);

		return filas.map((fila) => this.deFila(fila));
	}

	async obtener(id: number): Promise<CategoriaProductoRespuesta> {
		const filas = await this.ejecutar<FilaCategoriaProducto[]>('EXEC sp_CategoriasProductos_Listar @0', [id]);

		if (filas.length === 0) {
			throw new NotFoundException(MENSAJE_CATEGORIA_INEXISTENTE);
		}

		return this.deFila(filas[0]);
	}

	async crear(datos: CrearCategoriaProductoDto): Promise<CategoriaProductoRespuesta> {
		const filas = await this.ejecutar<FilaCategoriaProducto[]>('EXEC sp_CategoriasProductos_Insertar @0, @1', [
			datos.nombre.trim(),
			datos.estado ?? true
		]);

		return this.deFila(filas[0]);
	}

	async actualizar(id: number, datos: ActualizarCategoriaProductoDto): Promise<CategoriaProductoRespuesta> {
		const filas = await this.ejecutar<FilaCategoriaProducto[]>('EXEC sp_CategoriasProductos_Actualizar @0, @1, @2', [
			id,
			datos.nombre.trim(),
			datos.estado
		]);

		return this.deFila(filas[0]);
	}

	async cambiarEstado(id: number, estado: boolean): Promise<CategoriaProductoRespuesta> {
		const filas = await this.ejecutar<FilaCategoriaProducto[]>('EXEC sp_CategoriasProductos_CambiarEstado @0, @1', [id, estado]);

		return this.deFila(filas[0]);
	}

	async eliminar(id: number): Promise<void> {
		await this.ejecutar('EXEC sp_CategoriasProductos_Eliminar @0', [id]);
	}

	private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
		try {
			return (await this.dataSource.query(sentencia, parametros)) as T;
		} catch (error) {
			const { number } = error as { number?: number };
			const message = mensajeDelProcedimiento(error);

			// 51401 = nombre vacío, muy largo, espacios dobles
			// 51410 = estado nulo
			if ([51401, 51410].includes(number ?? 0)) {
				throw new BadRequestException(message);
			}

			// 51405 = no existe (actualizar)
			// 51406 = no existe (cambiar estado)
			// 51407 = no existe (eliminar)
			if ([51405, 51406, 51407].includes(number ?? 0)) {
				throw new NotFoundException(message ?? MENSAJE_CATEGORIA_INEXISTENTE);
			}

			// 51402 = nombre duplicado
			// 51411 = productos asociados
			if ([51402, 51411].includes(number ?? 0)) {
				throw new ConflictException(message ?? MENSAJE_CATEGORIA_EN_USO);
			}

			throw error;
		}
	}
}