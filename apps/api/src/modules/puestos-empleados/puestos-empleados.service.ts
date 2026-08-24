import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarPuestoEmpleadoDto } from './dto/actualizar-puesto-empleado.dto';
import { CrearPuestoEmpleadoDto } from './dto/crear-puesto-empleado.dto';
import { MENSAJE_PUESTO_EN_USO, MENSAJE_PUESTO_INEXISTENTE } from './mensajes';

export interface PuestoEmpleadoRespuesta {
	id: number;
	codigo: string;
	nombre: string;
	activo: boolean;
}

interface FilaPuestoEmpleado {
	ID: number;
	Codigo: string;
	Nombre: string;
	Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
	const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

	return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class PuestosEmpleadosService {
	constructor(private readonly dataSource: DataSource) {}

	private deFila(fila: FilaPuestoEmpleado): PuestoEmpleadoRespuesta {
		return {
			id: fila.ID,
			codigo: fila.Codigo,
			nombre: fila.Nombre,
			activo: Boolean(fila.Estado)
		};
	}

	async listar(): Promise<PuestoEmpleadoRespuesta[]> {
		const filas = await this.ejecutar<FilaPuestoEmpleado[]>('EXEC sp_PuestosEmpleados_Listar @0', [null]);

		return filas.map((fila) => this.deFila(fila));
	}

	async obtener(id: number): Promise<PuestoEmpleadoRespuesta> {
		const filas = await this.ejecutar<FilaPuestoEmpleado[]>('EXEC sp_PuestosEmpleados_Listar @0', [id]);

		if (filas.length === 0) {
			throw new NotFoundException(MENSAJE_PUESTO_INEXISTENTE);
		}

		return this.deFila(filas[0]);
	}

	async crear(datos: CrearPuestoEmpleadoDto): Promise<PuestoEmpleadoRespuesta> {
		const filas = await this.ejecutar<FilaPuestoEmpleado[]>('EXEC sp_PuestosEmpleados_Insertar @0, @1, @2', [
			datos.codigo.trim(),
			datos.nombre.trim(),
			datos.estado ?? true
		]);

		return this.deFila(filas[0]);
	}

	async actualizar(id: number, datos: ActualizarPuestoEmpleadoDto): Promise<PuestoEmpleadoRespuesta> {
		const filas = await this.ejecutar<FilaPuestoEmpleado[]>('EXEC sp_PuestosEmpleados_Actualizar @0, @1, @2, @3', [
			id,
			datos.codigo.trim(),
			datos.nombre.trim(),
			datos.estado
		]);

		return this.deFila(filas[0]);
	}

	async cambiarEstado(id: number, estado: boolean): Promise<PuestoEmpleadoRespuesta> {
		const filas = await this.ejecutar<FilaPuestoEmpleado[]>('EXEC sp_PuestosEmpleados_CambiarEstado @0, @1', [id, estado]);

		return this.deFila(filas[0]);
	}

	async eliminar(id: number): Promise<void> {
		await this.ejecutar('EXEC sp_PuestosEmpleados_Eliminar @0', [id]);
	}

	private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
		try {
			return (await this.dataSource.query(sentencia, parametros)) as T;
		} catch (error) {
			const { number } = error as { number?: number };
			const message = mensajeDelProcedimiento(error);

			if ([51201, 51202, 51210].includes(number ?? 0)) {
				throw new BadRequestException(message);
			}

			if ([51205, 51206, 51207].includes(number ?? 0)) {
				throw new NotFoundException(message ?? MENSAJE_PUESTO_INEXISTENTE);
			}

			if ([51203, 51204, 51211].includes(number ?? 0)) {
				throw new ConflictException(message ?? MENSAJE_PUESTO_EN_USO);
			}

			throw error;
		}
	}
}
