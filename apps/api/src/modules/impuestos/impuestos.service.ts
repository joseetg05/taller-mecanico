import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MENSAJE_IMPUESTO_INEXISTENTE } from './mensajes';

export interface ImpuestoRespuesta {
	id: number;
	nombre: string;
	porcentaje: number;
	activo: boolean;
}

interface FilaImpuesto {
	ID: number;
	Nombre: string;
	Porcentaje: number;
	Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
	const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

	return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class ImpuestosService {
	constructor(private readonly dataSource: DataSource) {}

	private deFila(fila: FilaImpuesto): ImpuestoRespuesta {
		return {
			id: fila.ID,
			nombre: fila.Nombre,
			porcentaje: Number(fila.Porcentaje),
			activo: Boolean(fila.Estado)
		};
	}

	async listar(): Promise<ImpuestoRespuesta[]> {
		const filas = await this.ejecutar<FilaImpuesto[]>('EXEC sp_Impuestos_Listar @0', [null]);

		return filas.map((fila) => this.deFila(fila));
	}

	async obtener(id: number): Promise<ImpuestoRespuesta> {
		const filas = await this.ejecutar<FilaImpuesto[]>('EXEC sp_Impuestos_Listar @0', [id]);

		if (filas.length === 0) {
			throw new NotFoundException(MENSAJE_IMPUESTO_INEXISTENTE);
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
