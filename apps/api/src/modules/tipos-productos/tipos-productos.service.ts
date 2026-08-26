import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MENSAJE_TIPO_PRODUCTO_INEXISTENTE } from './mensajes';

export interface TipoProductoRespuesta {
	id: number;
	nombre: string;
	activo: boolean;
}

interface FilaTipoProducto {
	ID: number;
	Nombre: string;
	Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
	const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

	return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class TiposProductosService {
	constructor(private readonly dataSource: DataSource) {}

	private deFila(fila: FilaTipoProducto): TipoProductoRespuesta {
		return {
			id: fila.ID,
			nombre: fila.Nombre,
			activo: Boolean(fila.Estado)
		};
	}

	async listar(): Promise<TipoProductoRespuesta[]> {
		const filas = await this.ejecutar<FilaTipoProducto[]>('EXEC sp_TiposProductos_Listar @0', [null]);

		return filas.map((fila) => this.deFila(fila));
	}

	async obtener(id: number): Promise<TipoProductoRespuesta> {
		const filas = await this.ejecutar<FilaTipoProducto[]>('EXEC sp_TiposProductos_Listar @0', [id]);

		if (filas.length === 0) {
			throw new NotFoundException(MENSAJE_TIPO_PRODUCTO_INEXISTENTE);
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
