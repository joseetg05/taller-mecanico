import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { enIsoUtc } from '../../common/fechas';
import { ACCION_CORREO_FALLIDO, MENSAJE_NOTIFICACION_INEXISTENTE, MENSAJE_SIN_DESTINO, MENSAJE_TIPO_INEXISTENTE, MODULO_BITACORA } from './mensajes';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { CorreoService } from './correo.service';
import { rutaDeLaReferencia } from './rutas';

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

/** El resultado de una tanda de envíos (#120). */
export interface ResultadoDelEnvio {
    /** `false` cuando falta `CORREO_HOST`: no es un error, es que el envío está desactivado. */
    activo: boolean;
    enviadas: number;
    /** Criterio 2: el usuario no tiene correo. Se omiten **sin error**. */
    sinCorreo: number;
    /** Criterio 3: falló después de los reintentos. Queda constancia y se devuelve la marca. */
    fallidas: number;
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
    private readonly logger = new Logger(NotificacionesService.name);

    constructor(
        private readonly dataSource: DataSource,
        private readonly correo: CorreoService,
        private readonly bitacoras: BitacorasService
    ) {}

    /**
     * #120 — manda las notificaciones pendientes de los tipos configurados.
     *
     * **Desacoplado del negocio**: no corre dentro de la transacción que generó la notificación, porque
     * un SMTP lento colgaría un guardado. La notificación ya está en la tabla; esto es un paso posterior.
     */
    async enviarPendientes(): Promise<ResultadoDelEnvio> {
        if (!this.correo.activo || this.correo.tipos.length === 0) {
            return { activo: false, enviadas: 0, sinCorreo: 0, fallidas: 0 };
        }

        /*
         * La toma **marca en el mismo paso** (`UPDATE ... OUTPUT`): con un `SELECT` y después un
         * `UPDATE`, dos instancias del proceso mandan el mismo correo dos veces.
         */
        const pendientes: {
            NotificacionID: number;
            Tipo: string | null;
            Mensaje: string;
            Correo: string | null;
            TablaReferencia: string | null;
            RegistroReferenciaID: number | null;
            UsuarioDestinoID: number;
        }[] = await this.ejecutar('EXEC sp_Notificaciones_TomarPendientesDeCorreo @Tipos = @0, @Cantidad = @1', [
            this.correo.tipos.join(','),
            20
        ]);

        let enviadas = 0;
        let sinCorreo = 0;
        let fallidas = 0;

        for (const pendiente of pendientes) {
            const destino = pendiente.Correo?.trim();

            /*
             * Criterio 2 — sin correo, **se omite sin error** y la notificación sigue disponible dentro
             * de la aplicación. Y se valida que **parezca** un correo: una dirección basura dispararía
             * los reintentos del criterio 3 sin razón.
             */
            if (!destino || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destino)) {
                sinCorreo += 1;
                await this.desmarcar(pendiente.NotificacionID);
                continue;
            }

            /* Criterio 5 — el enlace. Sin referencia va **sin enlace**, no con una URL rota. */
            const ruta = rutaDeLaReferencia(pendiente.TablaReferencia, pendiente.RegistroReferenciaID);
            const cuerpo = ruta
                ? `${pendiente.Mensaje}\n\nVer el registro: ${this.correo.urlBase}${ruta}`
                : pendiente.Mensaje;

            const enviada = await this.intentarEnvio(destino, `${pendiente.Tipo ?? 'Notificación'} · Taller Mecánico`, cuerpo);

            if (enviada) {
                enviadas += 1;
                continue;
            }

            fallidas += 1;

            /*
             * Criterio 3 — constancia del fallo **sin bloquear nada**, y la marca vuelve atrás para que
             * el próximo barrido lo reintente. `Notificaciones` no tiene contador de intentos ni campo
             * de error: por eso la constancia va al log y a la bitácora.
             */
            await this.desmarcar(pendiente.NotificacionID);
            this.logger.error(`No se pudo enviar la notificación ${pendiente.NotificacionID} a ${destino}.`);

            await this.bitacoras.registrar({
                usuarioId: pendiente.UsuarioDestinoID,
                direccionIp: null,
                modulo: MODULO_BITACORA,
                accion: ACCION_CORREO_FALLIDO,
                tipoOperacion: null,
                tablaAfectada: 'Notificaciones',
                registroAfectadoId: pendiente.NotificacionID,
                valoresNuevos: JSON.stringify({ intentos: this.correo.reintentos }),
                /* `varchar(300)` y CP1252: se recorta contando el prefijo y se escribe `->`, nunca la flecha (§11.7). */
                descripcion: `${ACCION_CORREO_FALLIDO}: notificación ${pendiente.NotificacionID} -> ${destino}, ${this.correo.reintentos} intentos.`.slice(0, 300)
            });
        }

        return { activo: true, enviadas, sinCorreo, fallidas };
    }

    /** Reintentos **acotados**, con espera creciente. */
    private async intentarEnvio(destino: string, asunto: string, cuerpo: string): Promise<boolean> {
        for (let intento = 1; intento <= this.correo.reintentos; intento += 1) {
            try {
                await this.correo.enviar(destino, asunto, cuerpo);
                return true;
            } catch {
                if (intento < this.correo.reintentos) {
                    await new Promise((seguir) => setTimeout(seguir, intento * 500));
                }
            }
        }

        return false;
    }

    private async desmarcar(notificacionId: number): Promise<void> {
        await this.ejecutar('EXEC sp_Notificaciones_DesmarcarEnviadaPorCorreo @NotificacionID = @0', [notificacionId]);
    }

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

        if (numero === 52203) {
            return new NotFoundException(message ?? MENSAJE_NOTIFICACION_INEXISTENTE);
        }

        if (numero === 51541) {
            return new NotFoundException(message ?? MENSAJE_NOTIFICACION_INEXISTENTE);
        }

        return error;
    }
}
