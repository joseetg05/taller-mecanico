import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MENSAJE_MARCA_PRODUCTO_INEXISTENTE } from './mensajes';

export interface MarcaProductoRespuesta {
	id: number;
	nombre: string;
	activo: boolean;
}

interface FilaMarcaProducto {
	ID: number;
	Nombre: string;
	Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
	const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

	return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class MarcasProductosService {
	constructor(private readonly dataSource: DataSource) {}

	private deFila(fila: FilaMarcaProducto): MarcaProductoRespuesta {
		return {
			id: fila.ID,
			nombre: fila.Nombre,
			activo: Boolean(fila.Estado)
		};
	}

	async listar(): Promise<MarcaProductoRespuesta[]> {
		const filas = await this.ejecutar<FilaMarcaProducto[]>('EXEC sp_MarcasProductos_Listar @0', [null]);

		return filas.map((fila) => this.deFila(fila));
	}

	async obtener(id: number): Promise<MarcaProductoRespuesta> {
		const filas = await this.ejecutar<FilaMarcaProducto[]>('EXEC sp_MarcasProductos_Listar @0', [id]);

		if (filas.length === 0) {
			throw new NotFoundException(MENSAJE_MARCA_PRODUCTO_INEXISTENTE);
		}

		return this.deFila(filas[0]);
	}

	private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
		try {
			return (await this.dataSource.query(sentencia, parametros)) as T;
		} catch (error) {
			const message = mensajeDelProcedimiento(error);

			throw error instanceof Error ? Object.assign(error, { message: message ?? error.message }) : error;
		}
	}
}
