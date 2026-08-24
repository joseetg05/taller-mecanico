import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { ActualizarConfiguracionDto } from './dto/actualizar-configuracion.dto';

/** Fila de `sp_ConfiguracionesGenerales_Obtener`/`_Actualizar`, con los nombres de la base. */
interface FilaConfiguracion {
    ConfiguracionID: number;
    NombreTaller: string;
    IdentificacionJuridica: string | null;
    Direccion: string;
    Telefono: string;
    Correo: string;
    RutaLogotipo: string | null;
    Moneda: string;
    FormatoCodigos: string;
    LimiteDescuentos: number | string | null;
    PorcentajeImpuestoDefault: number | string | null;
    HorarioApertura: string | Date;
    HorarioCierre: string | Date;
    PlazoGarantiasDefault: number | null;
    ExistenciaMinimaDefault: number | string | null;
    CostoManoObraHoraDefault: number | string | null;
    MaxIntentosFallidosSesion: number | null;
    MinutosBloqueoSesion: number | null;
}

export interface ConfiguracionRespuesta {
    id: number;
    nombreTaller: string;
    identificacionJuridica: string | null;
    direccion: string;
    telefono: string;
    correo: string;
    rutaLogotipo: string | null;
    moneda: string;
    formatoCodigos: string;
    limiteDescuentos: number | null;
    porcentajeImpuestoDefault: number | null;
    horarioApertura: string;
    horarioCierre: string;
    plazoGarantiasDefault: number | null;
    existenciaMinimaDefault: number | null;
    costoManoObraHoraDefault: number | null;
    maxIntentosFallidosSesion: number | null;
    minutosBloqueoSesion: number | null;
}

const numero = (valor: number | string | null): number | null => (valor === null ? null : Number(valor));

/**
 * `TIME` llega del driver `mssql` como un `Date` con la hora puesta sobre el 1970-01-01, no
 * como texto (la misma trampa de los `DATETIME2` en §11.3 de la guía técnica) — así que no
 * alcanza con `.slice`. Se lee en UTC porque `mssql` no aplica ningún huso a un `TIME`.
 */
const hhmm = (valor: string | Date): string => {
    const fecha = valor instanceof Date ? valor : new Date(`1970-01-01T${valor}Z`);

    return `${String(fecha.getUTCHours()).padStart(2, '0')}:${String(fecha.getUTCMinutes()).padStart(2, '0')}`;
};

export const MODULO_BITACORA = 'configuracion';
export const ACCION_MODIFICACION = 'Modificación de la configuración general';
export const PERMISO_ADMINISTRAR = 'configuracion/administrar';

/**
 * Configuración general del taller (#130-#132, CFG-01 a CFG-06). Una fila única —no hay
 * "varias configuraciones" en este proyecto—, leída y escrita por
 * `sql/procedimientos/configuracion.sql`: el ORM no emite UPDATE (criterio de toda
 * escritura por procedimiento, §4.1 de la guía técnica).
 */
@Injectable()
export class ConfiguracionService {
    constructor(
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    private aRespuesta(fila: FilaConfiguracion): ConfiguracionRespuesta {
        return {
            id: fila.ConfiguracionID,
            nombreTaller: fila.NombreTaller,
            identificacionJuridica: fila.IdentificacionJuridica,
            direccion: fila.Direccion,
            telefono: fila.Telefono,
            correo: fila.Correo,
            rutaLogotipo: fila.RutaLogotipo,
            moneda: fila.Moneda,
            formatoCodigos: fila.FormatoCodigos,
            limiteDescuentos: numero(fila.LimiteDescuentos),
            porcentajeImpuestoDefault: numero(fila.PorcentajeImpuestoDefault),
            horarioApertura: hhmm(fila.HorarioApertura),
            horarioCierre: hhmm(fila.HorarioCierre),
            plazoGarantiasDefault: fila.PlazoGarantiasDefault,
            existenciaMinimaDefault: numero(fila.ExistenciaMinimaDefault),
            costoManoObraHoraDefault: numero(fila.CostoManoObraHoraDefault),
            maxIntentosFallidosSesion: fila.MaxIntentosFallidosSesion,
            minutosBloqueoSesion: fila.MinutosBloqueoSesion
        };
    }

    async obtener(): Promise<ConfiguracionRespuesta> {
        const filas: FilaConfiguracion[] = await this.ejecutar('EXEC sp_ConfiguracionesGenerales_Obtener', []);

        if (filas.length === 0) {
            throw new NotFoundException('La configuración general no existe.');
        }

        return this.aRespuesta(filas[0]);
    }

    /**
     * `PATCH` parcial: cada campo ausente en el DTO viaja como `NULL` y el procedimiento lo
     * deja como está. `''` en los dos campos nullable (`identificacionJuridica`,
     * `rutaLogotipo`) los limpia — se distingue `undefined` de `''` acá, antes de mandarlos.
     */
    async actualizar(cambios: ActualizarConfiguracionDto, actual: { usuarioId: number }, direccionIp: string | null): Promise<ConfiguracionRespuesta> {
        const anterior = await this.obtener();

        const filas: FilaConfiguracion[] = await this.ejecutar(
            `EXEC sp_ConfiguracionesGenerales_Actualizar
                @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @14, @15, @16`,
            [
                cambios.nombreTaller ?? null,
                cambios.identificacionJuridica === undefined ? null : cambios.identificacionJuridica,
                cambios.direccion ?? null,
                cambios.telefono ?? null,
                cambios.correo ?? null,
                cambios.rutaLogotipo === undefined ? null : cambios.rutaLogotipo,
                cambios.moneda ?? null,
                cambios.formatoCodigos ?? null,
                cambios.limiteDescuentos ?? null,
                cambios.porcentajeImpuestoDefault ?? null,
                cambios.horarioApertura ?? null,
                cambios.horarioCierre ?? null,
                cambios.plazoGarantiasDefault ?? null,
                cambios.existenciaMinimaDefault ?? null,
                cambios.costoManoObraHoraDefault ?? null,
                cambios.maxIntentosFallidosSesion ?? null,
                cambios.minutosBloqueoSesion ?? null
            ]
        );

        const actualizada = this.aRespuesta(filas[0]);

        /*
         * Best-effort (§7.4): la fila ya quedó guardada; perder este registro no deja el
         * cambio huérfano de otra manera que auditoría. Se guarda el objeto completo antes
         * y después —no sólo lo que cambió— porque es una fila única con pocas columnas y
         * cualquiera de ellas puede importar para quien audite.
         */
        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_MODIFICACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'ConfiguracionesGenerales',
            registroAfectadoId: actualizada.id,
            valoresAnteriores: JSON.stringify(anterior),
            valoresNuevos: JSON.stringify(actualizada),
            descripcion: 'Se modificó la configuración general del taller.'
        });

        return actualizada;
    }

    private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    private traducir(error: unknown): unknown {
        const { number: numeroError, message } = error as { number?: number; message?: string };

        if (numeroError === 52401) {
            return new NotFoundException('La configuración general no existe.');
        }

        if (numeroError === 547) {
            return new BadRequestException('Uno de los valores no cumple las reglas de la configuración (formato de correo, horario de cierre antes que el de apertura, o un porcentaje fuera de 0 a 100).');
        }

        if (message) {
            return new ConflictException(message.replace(/^Error:\s*/, ''));
        }

        return new InternalServerErrorException('Ocurrió un error inesperado, intente nuevamente.');
    }
}
