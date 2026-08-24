import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { CrearGarantiaDto } from './dto/garantia.dto';
import { CrearReclamoDto } from './dto/reclamo.dto';
import { ResolverReclamoDto } from './dto/resolver.dto';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    MENSAJE_COBERTURA_INEXISTENTE,
    MENSAJE_FALTA_DOCUMENTO,
    MENSAJE_FALTA_ESTADO,
    MENSAJE_FALTA_FECHA_INICIO,
    MENSAJE_GARANTIA_INEXISTENTE,
    MENSAJE_ORDEN_INEXISTENTE,
    MENSAJE_SIN_PLAZO,
    MENSAJE_VENCIMIENTO_ANTERIOR,
    MENSAJE_VENTA_INEXISTENTE,
    MODULO_BITACORA,
    ACCION_RECLAMO,
    MENSAJE_FALTA_ESTADO_RECLAMO,
    MENSAJE_GARANTIA_VENCIDA,
    MENSAJE_SIN_DESCRIPCION,
    MENSAJE_USUARIO_INEXISTENTE,
    ACCION_ORDEN_DE_GARANTIA,
    MENSAJE_FALTA_RESULTADO,
    MENSAJE_ORDEN_NO_GENERADA,
    MENSAJE_RECLAMO_INEXISTENTE,
    MENSAJE_RECLAMO_YA_RESUELTO,
    MENSAJE_RESULTADO_INEXISTENTE,
    MENSAJE_SIN_ORDEN_DE_ORIGEN,
    MENSAJE_SIN_RESOLUCION
} from './mensajes';

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * `date` -> `YYYY-MM-DD`, **sin pasar por UTC**.
 *
 * `new Date(...).toISOString()` sobre un `date` de Costa Rica devuelve el día anterior: son las 18:00 del
 * día previo en UTC. Acá el día se toma tal cual lo trae el driver.
 */
export const enDia = (valor: Date | string | null): string | null => {
    if (!valor) {
        return null;
    }

    if (typeof valor === 'string') {
        return valor.slice(0, 10);
    }

    const anio = valor.getUTCFullYear();
    const mes = String(valor.getUTCMonth() + 1).padStart(2, '0');
    const dia = String(valor.getUTCDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
};

export interface CoberturaDeGarantia {
    id: number;
    nombre: string;
}

export interface GarantiaRespuesta {
    id: number;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    ventaId: number | null;
    venta: string | null;
    clienteId: number | null;
    cliente: string | null;
    fechaInicio: string | null;
    fechaVencimiento: string | null;
    condiciones: string | null;
    observaciones: string | null;
    estadoId: number;
    estado: string | null;
    coberturas: CoberturaDeGarantia[];
}

/** Una fila del listado (#115, criterio 1). */
export interface GarantiaListada {
    id: number;
    documento: string | null;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    ventaId: number | null;
    venta: string | null;
    clienteId: number | null;
    cliente: string | null;
    vehiculoId: number | null;
    /** **Vacío en las garantías de venta**: una venta de mostrador no tiene vehículo. */
    vehiculo: string | null;
    fechaInicio: string | null;
    fechaVencimiento: string | null;
    estadoId: number;
    estadoGuardado: string | null;
    /** Calculada contra la fecha del taller: `Vigente`, `Por vencer`, `Vencida` o `Anulada`. */
    vigencia: string;
    diasParaVencer: number;
    /** El estado guardado no coincide con la vigencia real: nadie lo actualiza al pasar la fecha. */
    estadoDesactualizado: boolean;
    coberturas: string | null;
    condiciones: string | null;
    observaciones: string | null;
}

export interface FiltrosDeGarantias {
    estadoGarantiaId?: number;
    clienteId?: number;
    desde?: string;
    hasta?: string;
    soloPorVencer?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeGarantias {
    total: number;
    pagina: number;
    tamanioPagina: number;
    /** El umbral de «por vencer», **definido en el procedimiento** y no repetido en el front. */
    diasUmbral: number;
    garantias: GarantiaListada[];
}

/** Un reclamo de garantía (#116 y #117). */
export interface ReclamoDeGarantia {
    id: number;
    garantiaId: number;
    /** `datetime2`: **sí** es un instante, al revés que las fechas de la garantía. */
    fechaReclamo: string | null;
    descripcionProblema: string | null;
    resolucion: string | null;
    fechaResolucion: string | null;
    usuarioRegistroId: number;
    registro: string | null;
    estadoId: number;
    estado: string | null;
}

/** Lo que hace falta —y si se puede— para la orden de garantía del criterio 2 del #117. */
export interface ContextoDeOrdenDeGarantia {
    reclamoGarantiaId: number;
    garantiaId: number;
    ordenOrigenId: number | null;
    ordenOrigen: string | null;
    vehiculoId: number | null;
    vehiculo: string | null;
    cotizacionId: number | null;
    clienteId: number | null;
    /** `false` en las garantías de venta: sin vehículo ni cotización no hay orden posible. */
    puedeGenerarOrden: boolean;
}

export interface ResolucionDeReclamo {
    reclamo: ReclamoDeGarantia;
    /** El código de la orden de garantía, o `null` si no se pidió o no se pudo. */
    ordenGenerada: string | null;
    /** Cuando la resolución salió bien pero la orden no: se dice, no se esconde. */
    avisoDeOrden: string | null;
}

export interface CatalogosDeGarantias {
    coberturas: CoberturaDeGarantia[];
    estados: { id: number; nombre: string }[];
    /** `int NULL`: sin plazo configurado, el vencimiento es obligatorio. */
    plazoGarantiasDefault: number | null;
}

interface FilaListado {
    GarantiaID: number;
    Documento: string | null;
    OrdenTrabajoID: number | null;
    OrdenTrabajo: string | null;
    VentaID: number | null;
    Venta: string | null;
    ClienteID: number | null;
    Cliente: string | null;
    VehiculoID: number | null;
    Vehiculo: string | null;
    FechaInicio: Date | string | null;
    FechaVencimiento: Date | string | null;
    EstadoGarantiaID: number;
    EstadoGuardado: string | null;
    Vigencia: string;
    DiasParaVencer: number;
    EstadoDesactualizado: boolean;
    Coberturas: string | null;
    Condiciones: string | null;
    Observaciones: string | null;
    DiasUmbral: number;
    TotalRegistros: number;
}

interface FilaReclamo {
    ReclamoGarantiaID: number;
    GarantiaID: number;
    FechaReclamo: Date | string | null;
    DescripcionProblema: string | null;
    Resolucion: string | null;
    FechaResolucion: Date | string | null;
    UsuarioRegistroID: number;
    Registro: string | null;
    EstadoReclamoGarantiaID: number;
    Estado: string | null;
}

interface FilaGarantia {
    GarantiaID: number;
    OrdenTrabajoID: number | null;
    OrdenTrabajo: string | null;
    VentaID: number | null;
    Venta: string | null;
    ClienteID: number | null;
    Cliente: string | null;
    FechaInicio: Date | string | null;
    FechaVencimiento: Date | string | null;
    Condiciones: string | null;
    Observaciones: string | null;
    EstadoGarantiaID: number;
    Estado: string | null;
    Coberturas: string;
}

/**
 * Garantías (#114 al #117).
 *
 * Dos cosas del esquema que atraviesan todo el módulo:
 *
 * - **las fechas son `date`** y no se convierten de zona: `enDia` en vez de `enIsoUtc`;
 * - **`Garantias` no tiene `ClienteID`**: el cliente sale por la orden o por la venta, en SQL.
 */
@Injectable()
export class GarantiasService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    async listarCatalogos(): Promise<CatalogosDeGarantias> {
        const filas: { Coberturas: string; Estados: string; PlazoGarantiasDefault: number | null }[] = await this.ejecutar(
            'EXEC sp_Garantias_ListarCatalogos',
            []
        );

        const fila = filas[0];

        return {
            coberturas: (JSON.parse(fila?.Coberturas || '[]') as { TipoCoberturaGarantiaID: number; Nombre: string }[]).map((cobertura) => ({
                id: cobertura.TipoCoberturaGarantiaID,
                nombre: cobertura.Nombre
            })),
            estados: (JSON.parse(fila?.Estados || '[]') as { EstadoGarantiaID: number; Nombre: string }[]).map((estado) => ({
                id: estado.EstadoGarantiaID,
                nombre: estado.Nombre
            })),
            plazoGarantiasDefault: fila?.PlazoGarantiasDefault ?? null
        };
    }

    /**
     * #115 — el listado. **Sólo lectura**: la notificación del criterio 3 **no se genera acá**.
     *
     * Generarla al abrir la pantalla llenaría la campana de duplicados con cada recarga —el defecto que
     * el #91 documentó—, así que vive en `sp_Garantias_NotificarProximasAVencer`, que es idempotente.
     */
    async listar(filtros: FiltrosDeGarantias): Promise<PaginaDeGarantias> {
        const pagina = filtros.pagina && filtros.pagina > 0 ? filtros.pagina : 1;
        const tamanioPagina = filtros.tamanioPagina && filtros.tamanioPagina > 0 ? filtros.tamanioPagina : 25;

        const filas: FilaListado[] = await this.ejecutar(
            'EXEC sp_Garantias_Listar @EstadoGarantiaID = @0, @ClienteID = @1, @Desde = @2, @Hasta = @3, @SoloPorVencer = @4, @Pagina = @5, @TamanioPagina = @6',
            [
                filtros.estadoGarantiaId ?? null,
                filtros.clienteId ?? null,
                /* `date`: día suelto, **sin `aUtc`**. */
                filtros.desde ? filtros.desde.slice(0, 10) : null,
                filtros.hasta ? filtros.hasta.slice(0, 10) : null,
                filtros.soloPorVencer ? 1 : 0,
                pagina,
                tamanioPagina
            ]
        );

        return {
            total: filas.length > 0 ? Number(filas[0].TotalRegistros) : 0,
            pagina,
            tamanioPagina,
            diasUmbral: filas.length > 0 ? Number(filas[0].DiasUmbral) : 30,
            garantias: filas.map((fila) => ({
                id: fila.GarantiaID,
                documento: fila.Documento ?? null,
                ordenTrabajoId: fila.OrdenTrabajoID ?? null,
                ordenTrabajo: fila.OrdenTrabajo ?? null,
                ventaId: fila.VentaID ?? null,
                venta: fila.Venta ?? null,
                clienteId: fila.ClienteID ?? null,
                cliente: fila.Cliente ?? null,
                vehiculoId: fila.VehiculoID ?? null,
                vehiculo: fila.Vehiculo ?? null,
                fechaInicio: enDia(fila.FechaInicio),
                fechaVencimiento: enDia(fila.FechaVencimiento),
                estadoId: fila.EstadoGarantiaID,
                estadoGuardado: fila.EstadoGuardado ?? null,
                vigencia: fila.Vigencia,
                diasParaVencer: Number(fila.DiasParaVencer),
                estadoDesactualizado: Boolean(fila.EstadoDesactualizado),
                coberturas: fila.Coberturas ?? null,
                condiciones: fila.Condiciones ?? null,
                observaciones: fila.Observaciones ?? null
            }))
        };
    }

    /**
     * #115, criterio 3 — genera los avisos de garantías por vencer. **Idempotente.**
     *
     * No escribe `Notificaciones` directo: llama al escritor único del #118,
     * `sp_Notificaciones_Insertar`, que este bloque estrenó en `notificaciones.sql`.
     */
    async notificarProximasAVencer(): Promise<{ generadas: number }> {
        const filas: { Generadas: number }[] = await this.ejecutar('EXEC sp_Garantias_NotificarProximasAVencer', []);

        return { generadas: Number(filas[0]?.Generadas ?? 0) };
    }

    async obtener(id: number): Promise<GarantiaRespuesta> {
        const filas: FilaGarantia[] = await this.ejecutar('EXEC sp_Garantias_Obtener @GarantiaID = @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_GARANTIA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    async crear(datos: CrearGarantiaDto, usuarioId: number, direccionIp: string | null): Promise<GarantiaRespuesta> {
        const filas: { GarantiaID: number }[] = await this.ejecutar(
            'DECLARE @id INT; EXEC sp_Garantias_Insertar @FechaInicio = @0, @EstadoGarantiaID = @1, @OrdenTrabajoID = @2, @VentaID = @3, @FechaVencimiento = @4, @Condiciones = @5, @Observaciones = @6, @Coberturas = @7, @GarantiaID = @id OUTPUT; SELECT GarantiaID = @id;',
            [
                /* **Sin `aUtc`**: son `date`. Convertirlas correría la fecha un día. */
                datos.fechaInicio.slice(0, 10),
                datos.estadoGarantiaId ?? null,
                datos.ordenTrabajoId ?? null,
                datos.ventaId ?? null,
                datos.fechaVencimiento ? datos.fechaVencimiento.slice(0, 10) : null,
                datos.condiciones ?? null,
                datos.observaciones ?? null,
                datos.coberturas?.length ? JSON.stringify(datos.coberturas) : null
            ]
        );

        const garantia = await this.obtener(filas[0].GarantiaID);

        /*
         * **Best-effort** (§7.4): la garantía deja su propia fila con documento, fechas y coberturas.
         * Perder la bitácora no deja el hecho huérfano.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Garantias',
            registroAfectadoId: garantia.id,
            valoresNuevos: JSON.stringify({
                documento: garantia.ordenTrabajo ?? garantia.venta,
                inicio: garantia.fechaInicio,
                vencimiento: garantia.fechaVencimiento
            }),
            /* `varchar(300)` y CP1252: se recorta contando el prefijo y se escribe `->`, nunca la flecha (§11.7). */
            descripcion: `${ACCION_ALTA} ${garantia.id}: ${garantia.ordenTrabajo ?? garantia.venta ?? '-'}, ${garantia.fechaInicio} -> ${garantia.fechaVencimiento}.`.slice(0, 300)
        });

        return garantia;
    }

    async listarEstadosDeReclamo(): Promise<{ id: number; nombre: string }[]> {
        const filas: { EstadoReclamoGarantiaID: number; Nombre: string }[] = await this.ejecutar(
            'EXEC sp_ReclamosGarantias_ListarEstados',
            []
        );

        return filas.map((fila) => ({ id: fila.EstadoReclamoGarantiaID, nombre: fila.Nombre }));
    }

    async listarReclamos(garantiaId: number): Promise<ReclamoDeGarantia[]> {
        const filas: FilaReclamo[] = await this.ejecutar('EXEC sp_ReclamosGarantias_ListarPorGarantia @GarantiaID = @0', [garantiaId]);

        return filas.map((fila) => this.deFilaReclamo(fila));
    }

    /**
     * #116 — registra el reclamo. Nace **pendiente** y notifica a quienes pueden resolverlo.
     *
     * La notificación es **best-effort dentro del procedimiento**: un problema con la campana no hace
     * perder el reclamo, que es el dato que importa.
     */
    async crearReclamo(datos: CrearReclamoDto, usuarioId: number, direccionIp: string | null): Promise<ReclamoDeGarantia> {
        const filas: { ReclamoGarantiaID: number }[] = await this.ejecutar(
            'DECLARE @id INT; EXEC sp_ReclamosGarantias_Insertar @GarantiaID = @0, @DescripcionProblema = @1, @UsuarioRegistroID = @2, @FechaReclamo = @3, @ConfirmadoVencida = @4, @ReclamoGarantiaID = @id OUTPUT; SELECT ReclamoGarantiaID = @id;',
            [
                datos.garantiaId,
                datos.descripcionProblema,
                usuarioId,
                /* `datetime2`: acá **sí** se normaliza a UTC (§11.3). */
                datos.fechaReclamo ? new Date(datos.fechaReclamo).toISOString() : null,
                datos.confirmadoVencida ? 1 : 0
            ]
        );

        const reclamos = await this.listarReclamos(datos.garantiaId);
        const reclamo = reclamos.find((candidato) => candidato.id === filas[0].ReclamoGarantiaID) ?? reclamos[0];

        /* **Best-effort** (§7.4): el reclamo deja su propia fila con descripción, fecha y usuario. */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_RECLAMO,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'ReclamosGarantias',
            registroAfectadoId: reclamo?.id ?? null,
            valoresNuevos: JSON.stringify({ garantiaId: datos.garantiaId, confirmadoVencida: Boolean(datos.confirmadoVencida) }),
            /* `varchar(300)` y CP1252: se recorta contando el prefijo y se escribe `->`, nunca la flecha (§11.7). */
            descripcion: `${ACCION_RECLAMO} ${reclamo?.id ?? '-'}: garantía ${datos.garantiaId} -> Pendiente.`.slice(0, 300)
        });

        return reclamo;
    }

    async obtenerContextoDeOrden(reclamoId: number): Promise<ContextoDeOrdenDeGarantia> {
        const filas: {
            ReclamoGarantiaID: number;
            GarantiaID: number;
            OrdenOrigenID: number | null;
            OrdenOrigen: string | null;
            VehiculoID: number | null;
            Vehiculo: string | null;
            CotizacionID: number | null;
            ClienteID: number | null;
            PuedeGenerarOrden: boolean;
        }[] = await this.ejecutar('EXEC sp_ReclamosGarantias_ObtenerContextoOrden @ReclamoGarantiaID = @0', [reclamoId]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_RECLAMO_INEXISTENTE);
        }

        const fila = filas[0];

        return {
            reclamoGarantiaId: fila.ReclamoGarantiaID,
            garantiaId: fila.GarantiaID,
            ordenOrigenId: fila.OrdenOrigenID ?? null,
            ordenOrigen: fila.OrdenOrigen ?? null,
            vehiculoId: fila.VehiculoID ?? null,
            vehiculo: fila.Vehiculo ?? null,
            cotizacionId: fila.CotizacionID ?? null,
            clienteId: fila.ClienteID ?? null,
            puedeGenerarOrden: Boolean(fila.PuedeGenerarOrden)
        };
    }

    /**
     * #117 — resuelve el reclamo y, si se pide, genera la orden de garantía.
     *
     * **Dos pasos, no uno.** La orden la inserta `sp_OrdenesTrabajo_Insertar` —el escritor único de
     * `OrdenesTrabajo`, del #63—, que abre su propia transacción y devuelve la orden como conjunto de
     * resultados: no se puede llamar desde dentro del procedimiento de resolución sin ensuciar su salida.
     *
     * El orden elegido es **resolver primero**: si la orden falla, la resolución ya quedó —que es el
     * dato importante— y la orden se puede crear después desde su módulo. Al revés quedaría una orden
     * huérfana de un reclamo sin resolver. La respuesta **dice** cuando eso pasó.
     */
    async resolverReclamo(
        reclamoId: number,
        datos: ResolverReclamoDto,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<ResolucionDeReclamo> {
        const contexto = await this.obtenerContextoDeOrden(reclamoId);

        if (datos.generarOrden && !contexto.puedeGenerarOrden) {
            throw new ConflictException(MENSAJE_SIN_ORDEN_DE_ORIGEN);
        }

        /*
         * La bitácora de quién resolvió va **dentro del procedimiento**, no acá: es el único registro de
         * ese dato —`ReclamosGarantias` no tiene `UsuarioResuelveID`— y por eso es transaccional.
         */
        await this.ejecutar(
            'EXEC sp_ReclamosGarantias_Resolver @ReclamoGarantiaID = @0, @EstadoReclamoGarantiaID = @1, @Resolucion = @2, @UsuarioResuelveID = @3, @FechaResolucion = @4, @DireccionIp = @5',
            [
                reclamoId,
                datos.estadoReclamoGarantiaId,
                datos.resolucion,
                usuarioId,
                /* `datetime2`: acá **sí** se normaliza a UTC (§11.3). */
                datos.fechaResolucion ? new Date(datos.fechaResolucion).toISOString() : null,
                direccionIp
            ]
        );

        const reclamos = await this.listarReclamos(contexto.garantiaId);
        const reclamo = reclamos.find((candidato) => candidato.id === reclamoId) ?? reclamos[0];

        let ordenGenerada: string | null = null;
        let avisoDeOrden: string | null = null;

        if (datos.generarOrden) {
            try {
                /*
                 * Criterio 2 — **la orden nace sin líneas y sin costo**. No hay marca de «sin costo» en el
                 * esquema: el total queda en cero porque no hay líneas, y la razón vive en las
                 * observaciones y en la bitácora, no en una columna.
                 *
                 * Reusa la cotización de la orden original porque `OrdenesTrabajo.CotizacionID` es
                 * `NOT NULL`: no se puede crear una orden sin cotización.
                 */
                const filas: { CodigoOrdenTrabajo?: string }[] = await this.ejecutar(
                    'EXEC sp_OrdenesTrabajo_Insertar @VehiculoID = @0, @FechaEstimadaEntrega = @1, @Prioridad = @2, @UsuarioID = @3, @CotizacionID = @4, @Observaciones = @5, @ObservacionHistorial = @6',
                    [
                        contexto.vehiculoId,
                        new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
                        'Media',
                        usuarioId,
                        contexto.cotizacionId,
                        (datos.observacionesOrden?.trim() || `Garantía del reclamo ${reclamoId}. Sin costo para el cliente.`).slice(0, 300),
                        `Orden de garantía por el reclamo ${reclamoId}.`.slice(0, 300)
                    ]
                );

                ordenGenerada = filas[0]?.CodigoOrdenTrabajo ?? null;

                await this.bitacoras.registrar({
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_ORDEN_DE_GARANTIA,
                    tipoOperacion: 'INSERT',
                    tablaAfectada: 'OrdenesTrabajo',
                    registroAfectadoId: reclamoId,
                    valoresNuevos: JSON.stringify({ reclamoId, orden: ordenGenerada }),
                    /* `varchar(300)` y CP1252: `->`, nunca la flecha (§11.7). */
                    descripcion: `${ACCION_ORDEN_DE_GARANTIA}: reclamo ${reclamoId} -> ${ordenGenerada ?? 'sin código'}, sin costo.`.slice(0, 300)
                });
            } catch {
                /* Se resolvió igual: se avisa, no se esconde ni se revierte la resolución. */
                avisoDeOrden = MENSAJE_ORDEN_NO_GENERADA;
            }
        }

        return { reclamo, ordenGenerada, avisoDeOrden };
    }

    protected deFilaReclamo(fila: FilaReclamo): ReclamoDeGarantia {
        return {
            id: fila.ReclamoGarantiaID,
            garantiaId: fila.GarantiaID,
            fechaReclamo: enIsoUtc(fila.FechaReclamo),
            descripcionProblema: fila.DescripcionProblema ?? null,
            resolucion: fila.Resolucion ?? null,
            fechaResolucion: enIsoUtc(fila.FechaResolucion),
            usuarioRegistroId: fila.UsuarioRegistroID,
            registro: fila.Registro ?? null,
            estadoId: fila.EstadoReclamoGarantiaID,
            estado: fila.Estado ?? null
        };
    }

    protected deFila(fila: FilaGarantia): GarantiaRespuesta {
        return {
            id: fila.GarantiaID,
            ordenTrabajoId: fila.OrdenTrabajoID ?? null,
            ordenTrabajo: fila.OrdenTrabajo ?? null,
            ventaId: fila.VentaID ?? null,
            venta: fila.Venta ?? null,
            clienteId: fila.ClienteID ?? null,
            cliente: fila.Cliente ?? null,
            /* `date`, no instante: nada de `enIsoUtc` acá. */
            fechaInicio: enDia(fila.FechaInicio),
            fechaVencimiento: enDia(fila.FechaVencimiento),
            condiciones: fila.Condiciones ?? null,
            observaciones: fila.Observaciones ?? null,
            estadoId: fila.EstadoGarantiaID,
            estado: fila.Estado ?? null,
            /* `FOR JSON PATH` omite las claves nulas: de ahí los `?? null` y los valores por omisión. */
            coberturas: (JSON.parse(fila.Coberturas || '[]') as { TipoCoberturaGarantiaID: number; Nombre: string }[]).map((cobertura) => ({
                id: cobertura.TipoCoberturaGarantiaID,
                nombre: cobertura.Nombre
            }))
        };
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `521xx` del módulo (§4.3 de la guía). */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 52101) {
            return new BadRequestException(message ?? MENSAJE_FALTA_FECHA_INICIO);
        }

        if (numero === 52102) {
            return new BadRequestException(message ?? MENSAJE_FALTA_DOCUMENTO);
        }

        if (numero === 52103) {
            return new NotFoundException(message ?? MENSAJE_ORDEN_INEXISTENTE);
        }

        if (numero === 52104) {
            return new NotFoundException(message ?? MENSAJE_VENTA_INEXISTENTE);
        }

        if (numero === 52105) {
            return new NotFoundException(message ?? MENSAJE_COBERTURA_INEXISTENTE);
        }

        if (numero === 52106) {
            return new NotFoundException(message ?? MENSAJE_GARANTIA_INEXISTENTE);
        }

        /*
         * **409**: los datos que mandó el usuario están bien; lo que falta es una configuración del
         * sistema. «Arreglá el dato» es 400; «no en este momento» es 409 (§4.3).
         */
        if (numero === 52107) {
            return new ConflictException(message ?? MENSAJE_SIN_PLAZO);
        }

        /* Criterio 3. **400**: hay que corregir la fecha. */
        if (numero === 52108) {
            return new BadRequestException(message ?? MENSAJE_VENCIMIENTO_ANTERIOR);
        }

        if (numero === 52111) {
            return new BadRequestException(message ?? MENSAJE_SIN_DESCRIPCION);
        }

        if (numero === 52112) {
            return new NotFoundException(message ?? MENSAJE_USUARIO_INEXISTENTE);
        }

        /*
         * Criterio 2 del #116. **409 y no 400**: el dato está bien, lo que pasa es que la garantía
         * venció. La misma petición con `confirmadoVencida: true` pasa.
         */
        if (numero === 52113) {
            return new ConflictException(message ?? MENSAJE_GARANTIA_VENCIDA);
        }

        if (numero === 52115) {
            return new BadRequestException(message ?? MENSAJE_SIN_RESOLUCION);
        }

        if (numero === 52116) {
            return new NotFoundException(message ?? MENSAJE_RECLAMO_INEXISTENTE);
        }

        /* **409**: el reclamo existe y los datos están bien; lo que no admite otra resolución es su estado. */
        if (numero === 52117) {
            return new ConflictException(message ?? MENSAJE_RECLAMO_YA_RESUELTO);
        }

        if (numero === 52118) {
            return new NotFoundException(message ?? MENSAJE_RESULTADO_INEXISTENTE);
        }

        if (numero === 52119) {
            return new BadRequestException(message ?? MENSAJE_FALTA_RESULTADO);
        }

        if (numero === 52114) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_ESTADO_RECLAMO);
        }

        /* **500**: no es culpa de quien pide; es el catálogo sin sembrar. */
        if (numero === 52109) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_ESTADO);
        }

        return error;
    }
}
