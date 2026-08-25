import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarUnidadMedidaDto } from './dto/actualizar-unidades-medida.dto';
import { CrearUnidadMedidaDto } from './dto/crear-unidades-medida.dto';
import { MENSAJE_UNIDAD_EN_USO, MENSAJE_UNIDAD_INEXISTENTE } from './mensajes';

export interface UnidadMedidaRespuesta {
	id: number;
	nombre: string;
	abreviatura: string;
	activo: boolean;
}

interface FilaUnidadMedida {
	ID: number;
	Nombre: string;
	Abreviatura: string;
	Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
	const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

	return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class UnidadesMedidaService {
	constructor(private readonly dataSource: DataSource) {}

	private deFila(fila: FilaUnidadMedida): UnidadMedidaRespuesta {
		return {
			id: fila.ID,
			nombre: fila.Nombre,
			abreviatura: fila.Abreviatura,
			activo: Boolean(fila.Estado)
		};
	}

	async listar(): Promise<UnidadMedidaRespuesta[]> {
		const filas = await this.ejecutar<FilaUnidadMedida[]>('EXEC sp_UnidadesMedida_Listar @0', [null]);

		return filas.map((fila) => this.deFila(fila));
	}

	async obtener(id: number): Promise<UnidadMedidaRespuesta> {
		const filas = await this.ejecutar<FilaUnidadMedida[]>('EXEC sp_UnidadesMedida_Listar @0', [id]);

		if (filas.length === 0) {
			throw new NotFoundException(MENSAJE_UNIDAD_INEXISTENTE);
		}

		return this.deFila(filas[0]);
	}

	async crear(datos: CrearUnidadMedidaDto): Promise<UnidadMedidaRespuesta> {
		const filas = await this.ejecutar<FilaUnidadMedida[]>('EXEC sp_UnidadesMedida_Insertar @0, @1, @2', [
			datos.nombre.trim(),
			datos.abreviatura.trim(),
			datos.estado ?? true
		]);

		return this.deFila(filas[0]);
	}

	async actualizar(id: number, datos: ActualizarUnidadMedidaDto): Promise<UnidadMedidaRespuesta> {
		const filas = await this.ejecutar<FilaUnidadMedida[]>('EXEC sp_UnidadesMedida_Actualizar @0, @1, @2, @3', [
			id,
			datos.nombre.trim(),
			datos.abreviatura.trim(),
			datos.estado
		]);

		return this.deFila(filas[0]);
	}

	async cambiarEstado(id: number, estado: boolean): Promise<UnidadMedidaRespuesta> {
		const filas = await this.ejecutar<FilaUnidadMedida[]>('EXEC sp_UnidadesMedida_CambiarEstado @0, @1', [id, estado]);

		return this.deFila(filas[0]);
	}

	async eliminar(id: number): Promise<void> {
		await this.ejecutar('EXEC sp_UnidadesMedida_Eliminar @0', [id]);
	}

	private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
		try {
			return (await this.dataSource.query(sentencia, parametros)) as T;
		} catch (error) {
			const { number } = error as { number?: number };
			const message = mensajeDelProcedimiento(error);

			if ([51501, 51502, 51510].includes(number ?? 0)) {
				throw new BadRequestException(message);
			}

			if ([51505, 51506, 51507].includes(number ?? 0)) {
				throw new NotFoundException(message ?? MENSAJE_UNIDAD_INEXISTENTE);
			}

			if ([51503, 51504, 51511].includes(number ?? 0)) {
				throw new ConflictException(message ?? MENSAJE_UNIDAD_EN_USO);
			}

			throw error;
		}
	}
}