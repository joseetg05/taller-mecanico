import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { CrearGarantiaDto } from './dto/garantia.dto';
import { CrearReclamoDto } from './dto/reclamo.dto';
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
    MENSAJE_USUARIO_INEXISTENTE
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
            coberturas: (JSON.parse(fila?.Coberturas || '[]') as { TipoCuberturaGarantia: number; Nombre: string }[]).map((cobertura) => ({
                id: cobertura.TipoCuberturaGarantia,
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
            coberturas: (JSON.parse(fila.Coberturas || '[]') as { TipoCuberturaGarantia: number; Nombre: string }[]).map((cobertura) => ({
                id: cobertura.TipoCuberturaGarantia,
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
