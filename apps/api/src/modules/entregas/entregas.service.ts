import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RegistrarEntregaDto } from './dto/registrar-entrega.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ENTREGA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_ENTREGA_DUPLICADA,
    MENSAJE_FALTAN_CONFIRMACIONES,
    MENSAJE_KILOMETRAJE_MENOR,
    MENSAJE_ORDEN_INEXISTENTE,
    MODULO_BITACORA
} from './mensajes';

/** Una entrega registrada (#76). */
export interface EntregaRespuesta {
    id: number;
    ordenTrabajoId: number;
    codigoOrden: string;
    clienteNombre: string;
    placa: string;
    kilometrajeSalida: number | null;
    fechaHoraEntrega: string | null;
    personaRecibe: string | null;
    observaciones: string | null;
    recomendaciones: string | null;
    proximaFechaServicio: string | null;
    estadoPagoId: number;
    estadoPago: string | null;
    aceptacionCliente: boolean;
}

/**
 * Lo que el formulario necesita **antes** de abrirse (#76, criterio 1).
 *
 * `kilometrajeIngreso` es contra lo que el criterio 2 valida: sin él, la pantalla dejaría el campo
 * libre y el usuario descubriría el rechazo después de llenar once campos.
 */
export interface ContextoDeEntrega {
    ordenTrabajoId: number;
    codigoOrden: string;
    estado: string | null;
    placa: string;
    kilometrajeIngreso: number | null;
    /** `'recepcion'` o `'vehiculo'`: la pantalla dice de dónde salió el número. */
    origenKilometraje: string;
    /** §2.d: **se muestra, no se registra.** La garantía es el #114. */
    plazoGarantiaDias: number | null;
    yaTieneEntrega: boolean;
    estadosPago: { estadoPagoId: number; nombre: string }[];
}

interface FilaEntrega {
    EntregaVehiculoID: number;
    OrdenTrabajoID: number;
    CodigoOrdenTrabajo: string;
    ClienteNombre: string;
    Placa: string;
    KilometrajeSalida: number | null;
    FechaHoraEntrega: Date | null;
    PersonaRecibe: string | null;
    Observaciones: string | null;
    Recomendaciones: string | null;
    ProximaFechaServicio: Date | null;
    EstadoPagoID: number;
    EstadoPago: string | null;
    AceptacionCliente: boolean;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Entregas de vehículos (#76, y base del #77).
 *
 * Todo pasa por `sql/procedimientos/entregas.sql` (criterio 6). El alta toca **cuatro tablas**
 * —entrega, cabecera de la orden, historial de estados y kilometraje del vehículo— y la transacción
 * vive en el procedimiento, con `ROLLBACK` completo.
 */
@Injectable()
export class EntregasService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    protected deFila(fila: FilaEntrega): EntregaRespuesta {
        return {
            id: fila.EntregaVehiculoID,
            ordenTrabajoId: fila.OrdenTrabajoID,
            codigoOrden: fila.CodigoOrdenTrabajo,
            clienteNombre: fila.ClienteNombre,
            placa: fila.Placa,
            kilometrajeSalida: fila.KilometrajeSalida ?? null,
            /* Toda fecha que sale de la base pasa por `enIsoUtc` (§11.3 de la guía). */
            fechaHoraEntrega: enIsoUtc(fila.FechaHoraEntrega),
            personaRecibe: fila.PersonaRecibe ?? null,
            observaciones: fila.Observaciones ?? null,
            recomendaciones: fila.Recomendaciones ?? null,
            proximaFechaServicio: enIsoUtc(fila.ProximaFechaServicio),
            estadoPagoId: fila.EstadoPagoID,
            estadoPago: fila.EstadoPago ?? null,
            aceptacionCliente: Boolean(fila.AceptacionCliente)
        };
    }

    async obtenerContexto(ordenTrabajoId: number): Promise<ContextoDeEntrega> {
        const filas: {
            OrdenTrabajoID: number;
            CodigoOrdenTrabajo: string;
            Estado: string | null;
            Placa: string;
            KilometrajeIngreso: number | null;
            OrigenKilometraje: string;
            PlazoGarantiaDias: number | null;
            YaTieneEntrega: boolean;
            EstadosPago: string;
        }[] = await this.ejecutar('EXEC sp_EntregasVehiculos_ObtenerContexto @0', [ordenTrabajoId]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_ORDEN_INEXISTENTE);
        }

        const fila = filas[0];

        return {
            ordenTrabajoId: fila.OrdenTrabajoID,
            codigoOrden: fila.CodigoOrdenTrabajo,
            estado: fila.Estado ?? null,
            placa: fila.Placa,
            kilometrajeIngreso: fila.KilometrajeIngreso ?? null,
            origenKilometraje: fila.OrigenKilometraje,
            plazoGarantiaDias: fila.PlazoGarantiaDias ?? null,
            yaTieneEntrega: Boolean(fila.YaTieneEntrega),
            estadosPago: JSON.parse(fila.EstadosPago ?? '[]') as { estadoPagoId: number; nombre: string }[]
        };
    }

    async obtenerPorOrden(ordenTrabajoId: number): Promise<EntregaRespuesta | null> {
        const filas: FilaEntrega[] = await this.ejecutar('EXEC sp_EntregasVehiculos_Listar @0, @1', [null, ordenTrabajoId]);

        return filas.length > 0 ? this.deFila(filas[0]) : null;
    }

    /**
     * Registro de la entrega (#76, criterios 1 a 6).
     *
     * La bitácora es **best-effort**: la entrega tiene su propia fila con todos sus datos y el cambio de
     * estado queda en `HistorialEstadosOrdenesTrabajo`, así que perder este registro no deja la
     * operación sin responsable (§7.4 de la guía).
     *
     * Lo que **sí** se anota acá y en ningún otro lado es **quién confirmó los trabajos realizados**,
     * porque esa marca no tiene columna (§2.a). Es información que sólo vive en la bitácora, y por eso
     * viaja en la descripción además de en los valores nuevos.
     */
    async registrar(ordenTrabajoId: number, datos: RegistrarEntregaDto, usuarioId: number, direccionIp: string | null): Promise<EntregaRespuesta> {
        const filas: FilaEntrega[] = await this.ejecutar('EXEC sp_EntregasVehiculos_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10', [
            ordenTrabajoId,
            usuarioId,
            datos.kilometrajeSalida,
            datos.personaRecibe.trim(),
            datos.estadoPagoId,
            datos.aceptacionCliente ? 1 : 0,
            datos.trabajosConfirmados ? 1 : 0,
            datos.fechaHoraEntrega ? new Date(datos.fechaHoraEntrega).toISOString() : null,
            datos.observaciones?.trim() || null,
            datos.recomendaciones?.trim() || null,
            datos.proximaFechaServicio ?? null
        ]);

        const entrega = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ENTREGA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'EntregasVehiculos',
            registroAfectadoId: entrega.id,
            valoresNuevos: JSON.stringify({
                orden: entrega.codigoOrden,
                kilometrajeSalida: entrega.kilometrajeSalida,
                personaRecibe: entrega.personaRecibe,
                estadoPago: entrega.estadoPago,
                aceptacionCliente: entrega.aceptacionCliente,
                /* Sin columna: **este es el único registro** de que se confirmaron los trabajos. */
                trabajosConfirmados: datos.trabajosConfirmados
            }),
            descripcion: `Entrega de la orden ${entrega.codigoOrden} a ${entrega.personaRecibe}. Trabajos confirmados por el usuario ${usuarioId}.`
        });

        return entrega;
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `512xx`. */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 51201) {
            return new NotFoundException(message ?? MENSAJE_ORDEN_INEXISTENTE);
        }

        /*
         * Criterio 3. **400**: faltan datos del cuerpo y hay que corregirlos, que es exactamente lo que
         * el usuario tiene que hacer —marcar las dos casillas—.
         */
        if (numero === 51202) {
            return new BadRequestException(message ?? MENSAJE_FALTAN_CONFIRMACIONES);
        }

        if (numero === 51203) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /*
         * Criterio 2. **400 y no 409**: el kilometraje es un dato del cuerpo que está mal y hay que
         * corregirlo. «Arreglá el dato» es 400 (§4.3 de la guía). Y acá **no hay forma de continuar**,
         * al contrario del #53.
         */
        if (numero === 51204) {
            return new BadRequestException(message ?? MENSAJE_KILOMETRAJE_MENOR);
        }

        /* §2.e: **409**. El cuerpo está bien; lo que no admite otra entrega es el estado del sistema. */
        if (numero === 51205) {
            return new ConflictException(message ?? MENSAJE_ENTREGA_DUPLICADA);
        }

        return error;
    }
}
