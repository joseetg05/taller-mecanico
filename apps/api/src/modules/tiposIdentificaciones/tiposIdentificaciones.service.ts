import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearTipoIdentificacionDto } from './dto/crear-tipoIdentificacion.dto';
import { ActualizarTipoIdentificacionDto } from './dto/actualizar-tipoIdentificacion.dto';
import { CambiarEstadoTipoIdentificacionDto } from './dto/cambiar-estado-tipoIdentificacion.dto';

export interface TipoIdentificacionRespuesta {
    id: number;
    codigo: string;
    nombre: string;
    activo: boolean;
}

interface FilaTipoIdentificacion {
    ID: number;
    Codigo: string;
    Nombre: string;
    Estado: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {

    const { message, originalError } = error as {
        message?: string;
        originalError?: { message?: string };
    };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

@Injectable()
export class TiposIdentificacionesService {

    constructor(private readonly dataSource: DataSource) {}

    private fila(fila: FilaTipoIdentificacion): TipoIdentificacionRespuesta {

        return {
            id: fila.ID,
            codigo: fila.Codigo,
            nombre: fila.Nombre,
            activo: Boolean(fila.Estado)
        };
    }

    private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {

        try {

            return (await this.dataSource.query(sentencia, parametros)) as T;

        } catch (error) {

            const { number } = error as { number?: number };

            const mensaje = mensajeDelProcedimiento(error);

            if (number === 51101 || number === 51102 || number === 51109 || number === 51110) {
                throw new BadRequestException(mensaje);
            }

            if (number === 51103 || number === 51104) {
                throw new ConflictException(mensaje);
            }

            if (number === 51105 || number === 51106 || number === 51107) {
                throw new NotFoundException(mensaje);
            }

            if (number === 51111) {
                throw new BadRequestException(mensaje);
            }

            throw error;
        }
    }

    async listar(): Promise<TipoIdentificacionRespuesta[]> {

        const filas: FilaTipoIdentificacion[] = await this.ejecutar(
            'EXEC sp_TiposIdentificaciones_Listar',
            []
        );

        return filas.map((fila) => this.fila(fila));
    }

    async crear(datos: CrearTipoIdentificacionDto): Promise<TipoIdentificacionRespuesta> {

        const filas: FilaTipoIdentificacion[] = await this.ejecutar(
            'EXEC sp_TiposIdentificaciones_Insertar @0, @1, @2',
            [
                datos.codigo.trim(),
                datos.nombre.trim(),
                datos.activo ?? true
            ]
        );

        return this.fila(filas[0]);
    }

    async actualizar(id: number, datos: ActualizarTipoIdentificacionDto): Promise<TipoIdentificacionRespuesta> {

        const filas: FilaTipoIdentificacion[] = await this.ejecutar(
            'EXEC sp_TiposIdentificaciones_Actualizar @0, @1, @2, @3',
            [
                id,
                datos.codigo.trim(),
                datos.nombre.trim(),
                datos.activo
            ]
        );

        return this.fila(filas[0]);
    }

    async cambiarEstado(id: number, datos: CambiarEstadoTipoIdentificacionDto): Promise<TipoIdentificacionRespuesta> {

        const filas: FilaTipoIdentificacion[] = await this.ejecutar(
            'EXEC sp_TiposIdentificaciones_CambiarEstado @0, @1',
            [
                id,
                datos.activo
            ]
        );

        return this.fila(filas[0]);
    }

    async eliminar(id: number): Promise<void> {

        await this.ejecutar(
            'EXEC sp_TiposIdentificaciones_Eliminar @0',
            [id]
        );
    }

}