import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** Evento a registrar. Sólo `usuarioId` es obligatorio: la tabla acepta el resto en NULL. */
export interface EventoDeBitacora {
    usuarioId: number;
    direccionIp?: string | null;
    modulo?: string | null;
    accion?: string | null;
    tipoOperacion?: 'INSERT' | 'UPDATE' | 'DELETE' | null;
    tablaAfectada?: string | null;
    registroAfectadoId?: number | null;
    valoresAnteriores?: string | null;
    valoresNuevos?: string | null;
    descripcion?: string | null;
}

/**
 * Auditoría (AUD-01). La escritura pasa por `sp_Bitacoras_Insertar`, creado en este
 * tiquete y versionado en `sql/procedimientos/usuarios.sql`: el ORM no emite INSERT.
 *
 * Un fallo al auditar NUNCA rompe la petición que se está auditando: se registra en el
 * log del servidor y la respuesta original (el 403, por ejemplo) sigue su curso.
 */
@Injectable()
export class BitacorasService {
    private readonly logger = new Logger(BitacorasService.name);

    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    async registrar(evento: EventoDeBitacora): Promise<void> {
        try {
            await this.dataSource.query('EXEC sp_Bitacoras_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9', [
                evento.usuarioId,
                evento.direccionIp ?? null,
                evento.modulo ?? null,
                evento.accion ?? null,
                evento.tipoOperacion ?? null,
                evento.tablaAfectada ?? null,
                evento.registroAfectadoId ?? null,
                evento.valoresAnteriores ?? null,
                evento.valoresNuevos ?? null,
                evento.descripcion ?? null
            ]);
        } catch (excepcion) {
            this.logger.error('No se pudo registrar el evento en la bitácora.', excepcion instanceof Error ? excepcion.stack : String(excepcion));
        }
    }
}
