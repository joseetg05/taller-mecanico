import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { enIsoUtc } from '../../common/fechas';
import { MENSAJE_NOTIFICACION_INEXISTENTE, MENSAJE_SIN_DESTINO, MENSAJE_TIPO_INEXISTENTE } from './mensajes';

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

export interface Notificacion {
    id: number;
    tipoId: number;
    tipo: string | null;
    mensaje: string;
    usuarioDestinoId: number;
    tablaReferencia: string | null;
    registroReferenciaId: number | null;
    fechaGeneracion: string | null;
    leida: boolean;
    enviadaPorCorreo: boolean;
}

export interface PaginaDeNotificaciones {
    total: number;
    pagina: number;
    tamanioPagina: number;
    /** El contador de la campana: **todas** las no leídas del usuario, no las de esta página. */
    noLeidas: number;
    notificaciones: Notificacion[];
}

export interface ResultadoDelBarrido {
    generadas: number;
    /**
     * Claves de permiso que el mapa de eventos usa y que **no existen o no están asignadas a nadie**.
     *
     * Una clave así produce cero notificaciones **en silencio**, que es el peor resultado posible: por
     * eso se devuelve en vez de dejarla pasar.
     */
    clavesFaltantes: string[];
}

interface FilaNotificacion {
    NotificacionID: number;
    TipoNotificacionID: number;
    Tipo: string | null;
    Mensaje: string;
    UsuarioDestinoID: number;
    TablaReferencia: string | null;
    RegistroReferenciaID: number | null;
    FechaGeneracion: Date | string | null;
    NotificacionLeida: boolean;
    EnviadaPorCorreo: boolean;
    TotalRegistros: number;
    NoLeidas: number;
}

/**
 * Notificaciones (#118 al #120).
 *
 * **`sp_Notificaciones_Insertar` es el único procedimiento que escribe la tabla.** El #90 escribía
 * directo desde inventario; el #118 lo reencaminó. Comprobable con
 * `grep -rn "INSERT INTO dbo.Notificaciones"` sobre los `.sql`: una sola línea, y está en
 * `notificaciones.sql`.
 */
@Injectable()
export class NotificacionesService {
    constructor(private readonly dataSource: DataSource) {}

    async listarTipos(): Promise<{ id: number; nombre: string }[]> {
        const filas: { TipoNotificacionID: number; Nombre: string; Estado: boolean }[] = await this.ejecutar(
            'EXEC sp_TiposNotificaciones_Sembrar',
            []
        );

        return filas.filter((fila) => fila.Estado).map((fila) => ({ id: fila.TipoNotificacionID, nombre: fila.Nombre }));
    }

    /** La bandeja **del usuario de la sesión**: quién pregunta no viaja en el cuerpo (trampa 4). */
    async listar(
        usuarioId: number,
        filtros: { soloNoLeidas?: boolean; tipoNotificacionId?: number; pagina?: number; tamanioPagina?: number }
    ): Promise<PaginaDeNotificaciones> {
        const pagina = filtros.pagina && filtros.pagina > 0 ? filtros.pagina : 1;
        const tamanioPagina = filtros.tamanioPagina && filtros.tamanioPagina > 0 ? filtros.tamanioPagina : 25;

        const filas: FilaNotificacion[] = await this.ejecutar(
            'EXEC sp_Notificaciones_ListarPorUsuario @UsuarioID = @0, @SoloNoLeidas = @1, @TipoNotificacionID = @2, @Pagina = @3, @TamanioPagina = @4',
            [usuarioId, filtros.soloNoLeidas ? 1 : 0, filtros.tipoNotificacionId ?? null, pagina, tamanioPagina]
        );

        return {
            total: filas.length > 0 ? Number(filas[0].TotalRegistros) : 0,
            pagina,
            tamanioPagina,
            /* Con la página vacía el contador igual se pide, porque puede haber no leídas en otro filtro. */
            noLeidas: filas.length > 0 ? Number(filas[0].NoLeidas) : await this.contarNoLeidas(usuarioId),
            notificaciones: filas.map((fila) => ({
                id: fila.NotificacionID,
                tipoId: fila.TipoNotificacionID,
                tipo: fila.Tipo ?? null,
                mensaje: fila.Mensaje,
                usuarioDestinoId: fila.UsuarioDestinoID,
                tablaReferencia: fila.TablaReferencia ?? null,
                registroReferenciaId: fila.RegistroReferenciaID ?? null,
                fechaGeneracion: enIsoUtc(fila.FechaGeneracion),
                leida: Boolean(fila.NotificacionLeida),
                enviadaPorCorreo: Boolean(fila.EnviadaPorCorreo)
            }))
        };
    }

    async marcarLeida(notificacionId: number, usuarioId: number): Promise<{ noLeidas: number }> {
        /* El procedimiento valida que la notificación **sea de este usuario**: no se marca la de otro. */
        await this.ejecutar('EXEC sp_Notificaciones_MarcarLeida @0, @1', [notificacionId, usuarioId]);

        return { noLeidas: await this.contarNoLeidas(usuarioId) };
    }

    /** #119, criterio 5 — todas las del usuario. **Sólo las suyas**: el filtro está en el procedimiento. */
    async marcarTodasLeidas(usuarioId: number): Promise<{ marcadas: number; noLeidas: number }> {
        const filas: { Marcadas: number }[] = await this.ejecutar(
            'DECLARE @n INT; EXEC sp_Notificaciones_MarcarTodasLeidas @UsuarioID = @0, @Marcadas = @n OUTPUT;',
            [usuarioId]
        );

        return { marcadas: Number(filas[0]?.Marcadas ?? 0), noLeidas: await this.contarNoLeidas(usuarioId) };
    }

    /**
     * #118 — el barrido de eventos. Lo dispara alguien: **no hay programador de tareas**.
     *
     * Devuelve las claves de permiso faltantes para que un mapa mal configurado no se traduzca en cero
     * notificaciones silenciosas.
     */
    async generarPendientes(): Promise<ResultadoDelBarrido> {
        const filas: { Generadas: number; ClavesFaltantes: string | null }[] = await this.ejecutar(
            'EXEC sp_Notificaciones_GenerarPendientes',
            []
        );

        return {
            generadas: Number(filas[0]?.Generadas ?? 0),
            clavesFaltantes: filas[0]?.ClavesFaltantes ? filas[0].ClavesFaltantes.split(', ') : []
        };
    }

    private async contarNoLeidas(usuarioId: number): Promise<number> {
        const filas: { NoLeidas: number }[] = await this.ejecutar(
            'SELECT NoLeidas = COUNT(*) FROM dbo.Notificaciones WHERE UsuarioDestinoID = @0 AND NotificacionLeida = 0',
            [usuarioId]
        );

        return Number(filas[0]?.NoLeidas ?? 0);
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `522xx` del módulo (§4.3), más el `51541` heredado del #90 (ver el `.sql`). */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 52201) {
            return new NotFoundException(message ?? MENSAJE_TIPO_INEXISTENTE);
        }

        if (numero === 52202) {
            return new BadRequestException(message ?? MENSAJE_SIN_DESTINO);
        }

        if (numero === 51541) {
            return new NotFoundException(message ?? MENSAJE_NOTIFICACION_INEXISTENTE);
        }

        return error;
    }
}
