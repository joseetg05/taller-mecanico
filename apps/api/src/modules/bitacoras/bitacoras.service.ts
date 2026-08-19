import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';

/**
 * Con quién ejecutar la escritura: el `DataSource` de siempre, o el `EntityManager` de
 * una transacción abierta por quien llama, para que el evento entre o no entre junto
 * con la operación que audita.
 */
type Ejecutor = Pick<DataSource, 'query'> | Pick<EntityManager, 'query'>;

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
 * Acciones que este proyecto escribe en `Bitacoras` y después vuelve a leer. Están
 * acá, como constantes, porque desde la #29 dejaron de ser sólo texto de auditoría:
 * la comparación entre las dos es lo que decide si una contraseña es temporal.
 */
export const ACCION_RESTABLECIMIENTO = 'Restablecimiento de contraseña';

export const ACCION_CAMBIO_DE_CONTRASENIA = 'Cambio de contraseña';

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
            await this.insertar(evento);
        } catch (excepcion) {
            this.logger.error('No se pudo registrar el evento en la bitácora.', excepcion instanceof Error ? excepcion.stack : String(excepcion));
        }
    }

    /**
     * Igual que `registrar`, pero **propaga el error** (issue #29).
     *
     * Auditar es best-effort en todo el resto del proyecto a propósito: que no se pueda
     * escribir un registro no puede romper la operación auditada. El restablecimiento y
     * el cambio de contraseña son la excepción, porque desde la #29 esos dos eventos no
     * son sólo auditoría: son el dato que dice si la contraseña vigente es temporal
     * (`debeCambiarContrasenia`). Si el del restablecimiento se pierde, el usuario nunca
     * queda obligado a cambiarla; si se pierde el del cambio, queda obligado para
     * siempre. En los dos casos es preferible que la operación falle y se reintente.
     *
     * Con `ejecutor` el INSERT entra en la transacción de quien llama, que es lo que
     * hace que la contraseña y su evento sean atómicos: fallar acá tiene que deshacer
     * también el cambio de contraseña, o quedaría una temporal que nadie conoce.
     */
    async registrarObligatorio(evento: EventoDeBitacora, ejecutor?: Ejecutor): Promise<void> {
        await this.insertar(evento, ejecutor);
    }

    /**
     * Si la contraseña vigente del usuario es una temporal que todavía no cambió
     * (criterio 3 de la #29).
     *
     * `Usuarios` no tiene ninguna columna para este estado y su DDL no es de este
     * proyecto, así que se deriva de la propia bitácora: la contraseña es temporal
     * cuando el último `'Restablecimiento de contraseña'` que recibió el usuario es
     * posterior al último `'Cambio de contraseña'` que hizo. En el restablecimiento el
     * usuario es el afectado (`RegistroAfectadoID`, porque `UsuarioID` es el
     * administrador que lo ejecutó) y en el cambio propio es `UsuarioID`.
     *
     * Se compara por `BitacoraID` y no por `FechaHora`: es la identidad, siempre
     * creciente, y no depende de la precisión del reloj para dos eventos del mismo
     * instante.
     *
     * Es un SELECT, así que no necesita procedimiento: la regla del proyecto (criterio
     * 6) prohíbe INSERT, UPDATE y DELETE por el ORM, no las lecturas.
     */
    async debeCambiarContrasenia(usuarioId: number): Promise<boolean> {
        const filas: { UltimoRestablecimiento: number | null; UltimoCambio: number | null }[] = await this.dataSource.query(
            `SELECT
                 (SELECT MAX(BitacoraID) FROM dbo.Bitacoras WHERE Accion = @1 AND RegistroAfectadoID = @0) AS UltimoRestablecimiento,
                 (SELECT MAX(BitacoraID) FROM dbo.Bitacoras WHERE Accion = @2 AND UsuarioID = @0)          AS UltimoCambio`,
            [usuarioId, ACCION_RESTABLECIMIENTO, ACCION_CAMBIO_DE_CONTRASENIA]
        );

        const { UltimoRestablecimiento: restablecimiento, UltimoCambio: cambio } = filas[0] ?? { UltimoRestablecimiento: null, UltimoCambio: null };

        // Sin restablecimientos no hay nada que forzar; con uno posterior al último
        // cambio, la contraseña vigente sigue siendo la temporal.
        return restablecimiento !== null && restablecimiento > (cambio ?? 0);
    }

    private async insertar(evento: EventoDeBitacora, ejecutor: Ejecutor = this.dataSource): Promise<void> {
        await ejecutor.query('EXEC sp_Bitacoras_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9', [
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
    }
}
