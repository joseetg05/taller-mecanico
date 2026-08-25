import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearCategoriaServicioDto } from './dto/crear-categoria-servicio.dto';
import { ActualizarCategoriaServicioDto } from './dto/actualizar-categoria-servicio.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_CREAR_CATEGORIA,
    ACCION_ACTUALIZAR_CATEGORIA,
    ACCION_ELIMINAR_CATEGORIA,
    MENSAJE_CATEGORIA_EN_USO,
    MENSAJE_CATEGORIA_INEXISTENTE,
    MENSAJE_NOMBRE_CATEGORIA_DUPLICADO,
    MENSAJE_NOMBRE_CATEGORIA_OBLIGATORIO,
    MODULO_BITACORA_CATEGORIAS,
} from './mensajes-categorias';

/**
 * Una categoría de servicios del catálogo.
 */
export interface CategoriaServicioRespuesta {
    id: number;
    nombre: string;
    activo: boolean;
    serviciosAsociados: number;
}

interface FilaCategoria {
    ID: number;
    Nombre: string;
    Estado: boolean;
    ServiciosAsociados: number;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };
    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Categorías de servicios.
 *
 * Todo pasa por procedimientos almacenados; el ORM no emite INSERT, UPDATE ni DELETE directos.
 */
@Injectable()
export class CategoriasServiciosService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService,
    ) {}

    private deFila(fila: FilaCategoria): CategoriaServicioRespuesta {
        return {
            id: fila.ID,
            nombre: fila.Nombre,
            activo: Boolean(fila.Estado),
            serviciosAsociados: Number(fila.ServiciosAsociados ?? 0),
        };
    }

    /* ============================================================
       Lectura
       ============================================================ */

    async listar(): Promise<CategoriaServicioRespuesta[]> {
        const filas: FilaCategoria[] = await this.ejecutar('EXEC sp_CategoriasServicios_Listar @0', [null]);
        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<CategoriaServicioRespuesta> {
        const filas: FilaCategoria[] = await this.ejecutar('EXEC sp_CategoriasServicios_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_CATEGORIA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /* ============================================================
       Alta
       ============================================================ */

    async insertar(
        datos: CrearCategoriaServicioDto,
        usuarioId: number,
        direccionIp: string | null,
    ): Promise<CategoriaServicioRespuesta> {
        const filas: FilaCategoria[] = await this.ejecutar(
            'EXEC sp_CategoriasServicios_Insertar @0, @1',
            [datos.nombre, datos.estado ?? true],
        );

        const categoria = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA_CATEGORIAS,
            accion: ACCION_CREAR_CATEGORIA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'CategoriasServicios',
            registroAfectadoId: categoria.id,
            valoresNuevos: JSON.stringify(datos),
            descripcion: `Creación de la categoría "${datos.nombre}".`,
        });

        return categoria;
    }

    /* ============================================================
       Edición
       ============================================================ */

    async actualizar(
        id: number,
        datos: ActualizarCategoriaServicioDto,
        usuarioId: number,
        direccionIp: string | null,
    ): Promise<CategoriaServicioRespuesta> {
        const anterior = await this.obtener(id).catch(() => null);

        const filas: FilaCategoria[] = await this.ejecutar(
            'EXEC sp_CategoriasServicios_Actualizar @0, @1, @2',
            [id, datos.nombre ?? null, datos.estado ?? null],
        );

        const categoria = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA_CATEGORIAS,
            accion: ACCION_ACTUALIZAR_CATEGORIA,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'CategoriasServicios',
            registroAfectadoId: id,
            valoresAnteriores: anterior ? JSON.stringify(anterior) : null,
            valoresNuevos: JSON.stringify(datos),
            descripcion: `Actualización de la categoría ${id}.`,
        });

        return categoria;
    }

    /* ============================================================
       Cambio de estado
       ============================================================ */

    async cambiarEstado(id: number, estado: boolean): Promise<CategoriaServicioRespuesta> {
        const filas: FilaCategoria[] = await this.ejecutar(
            'EXEC sp_CategoriasServicios_CambiarEstado @0, @1',
            [id, estado],
        );
        return this.deFila(filas[0]);
    }

    /* ============================================================
       Eliminación
       ============================================================ */

    async eliminar(id: number, usuarioId: number, direccionIp: string | null): Promise<void> {
        const anterior = await this.obtener(id).catch(() => null);

        await this.ejecutar('EXEC sp_CategoriasServicios_Eliminar @0', [id]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA_CATEGORIAS,
            accion: ACCION_ELIMINAR_CATEGORIA,
            tipoOperacion: 'DELETE',
            tablaAfectada: 'CategoriasServicios',
            registroAfectadoId: id,
            valoresAnteriores: anterior ? JSON.stringify(anterior) : null,
            descripcion: `Eliminación de la categoría ${id}${anterior ? ` ("${anterior.nombre}")` : ''}.`,
        });
    }

    /* ============================================================
       Utilidades
       ============================================================ */

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `516xx`. */
    protected traducir(error: unknown): unknown {
        const { number: numeroDeError } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /* Nombre obligatorio faltante. **400**. */
        if (numeroDeError === 51601) {
            return new BadRequestException(message ?? MENSAJE_NOMBRE_CATEGORIA_OBLIGATORIO);
        }

        /* Nombre duplicado. **409 Conflict**. */
        if (numeroDeError === 51602) {
            return new ConflictException(message ?? MENSAJE_NOMBRE_CATEGORIA_DUPLICADO);
        }

        /* Categoría inexistente. **404**. */
        if (numeroDeError === 51603) {
            return new NotFoundException(message ?? MENSAJE_CATEGORIA_INEXISTENTE);
        }

        /* Estado nulo. **400**. */
        if (numeroDeError === 51610) {
            return new BadRequestException(message ?? 'El estado no puede ser nulo.');
        }

        /* Categoría en uso, no se puede eliminar. **409 Conflict**. */
        if (numeroDeError === 51611) {
            return new ConflictException(message ?? MENSAJE_CATEGORIA_EN_USO);
        }

        return error;
    }
}
