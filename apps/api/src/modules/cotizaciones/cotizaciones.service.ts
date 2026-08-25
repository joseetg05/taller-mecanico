import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearCotizacionDto } from './dto/crear-cotizacion.dto';
import { ActualizarCotizacionDto } from './dto/actualizar-cotizacion.dto';
import { ResolverCotizacionDto } from './dto/resolver-cotizacion.dto';
import { ConvertirCotizacionDto } from './dto/convertir-cotizacion.dto';
import { OrdenRespuesta, OrdenesService } from '../ordenes/ordenes.service';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_ALTA,
    ACCION_CONVERSION,
    ACCION_DESCUENTO_AUTORIZADO,
    ACCION_ENVIO,
    ACCION_MODIFICACION,
    ACCION_RESOLUCION,
    MENSAJE_SOLO_APROBADA,
    MENSAJE_YA_TIENE_ORDEN,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_TIPO_INVALIDO,
    MENSAJE_VENCIDA,
    MENSAJE_NO_MODIFICABLE,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_COTIZACION_INEXISTENTE,
    MENSAJE_DESCUENTO_NO_AUTORIZADO,
    MODULO_BITACORA,
    PERMISO_APLICAR_DESCUENTO
} from './mensajes';
import { enIsoUtc } from '../../common/fechas';

/** Una línea de mano de obra ya guardada. `aprobado` lo resuelve el #62. */
export interface ServicioDeCotizacion {
    id: number;
    servicioId: number;
    nombre: string | null;
    codigoInterno: string | null;
    horasManoObra: number | null;
    costoManoObra: number | null;
    aprobado: boolean;
}

export interface RepuestoDeCotizacion {
    id: number;
    productoId: number;
    nombre: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
    aprobado: boolean;
}

/** Los campos del criterio 2, con el texto resuelto y las dos listas. */
export interface CotizacionRespuesta {
    id: number;
    codigo: string;
    diagnosticoId: number;
    codigoRecepcion: string;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    fechaEmision: string | null;
    fechaVencimiento: string | null;
    subtotal: number | null;
    impuestos: number | null;
    descuentos: number | null;
    total: number | null;
    condiciones: string | null;
    estadoCotizacionId: number;
    estado: string | null;
    usuarioResuelveId: number | null;
    usuarioResuelveNombre: string | null;
    fechaResolucion: string | null;
    /**
     * Vencida **de hecho**: la fecha ya pasó y el estado sigue en `'Pendiente'` o `'Enviada'`. Lo
     * calcula el procedimiento para que no haga falta un proceso que recorra la tabla cambiando
     * estados.
     */
    estaVencida: boolean;
    servicios: ServicioDeCotizacion[];
    repuestos: RepuestoDeCotizacion[];
}

/** Lo que la pantalla necesita para armar la cotización antes de guardarla (criterio 1). */
export interface PrecargaDeCotizacion {
    diagnosticoId: number;
    clienteId: number;
    clienteNombre: string;
    vehiculoId: number;
    placa: string;
    marca: string | null;
    modelo: string | null;
    codigoRecepcion: string;
    problemasEncontrados: string | null;
    recomendaciones: string | null;
    manoObraEstimadaHoras: number | null;
    costoEstimado: number | null;
    /** El límite vigente, para que la pantalla avise **antes** de mandar el descuento. */
    limiteDescuentos: number | null;
    servicios: {
        servicioId: number;
        nombre: string;
        codigoInterno: string;
        /** Las horas del diagnóstico repartidas entre sus servicios. Es una sugerencia editable. */
        horasSugeridas: number | null;
        precioCatalogo: number | null;
        porcentajeImpuesto: number | null;
    }[];
    repuestos: {
        productoId: number;
        nombre: string;
        codigoInterno: string;
        cantidad: number | null;
        precioCatalogo: number | null;
        porcentajeImpuesto: number | null;
        existenciaDisponible: number | null;
    }[];
}

export interface FiltrosDeCotizaciones {
    diagnosticoId?: number;
    clienteId?: number;
    vehiculoId?: number;
    estadoCotizacionId?: number;
    desde?: string;
    hasta?: string;
}

interface FilaCotizacion {
    CotizacionID: number;
    CodigoCotizacion: string;
    DiagnosticoID: number;
    CodigoRecepcion: string;
    ClienteID: number;
    ClienteNombre: string;
    VehiculoID: number;
    Placa: string;
    Marca: string | null;
    Modelo: string | null;
    FechaEmision: Date | null;
    FechaVencimiento: Date | null;
    Subtotal: number | string | null;
    Impuestos: number | string | null;
    Descuentos: number | string | null;
    Total: number | string | null;
    Condiciones: string | null;
    EstadoCotizacionID: number;
    Estado: string | null;
    UsuarioResuelveID: number | null;
    UsuarioResuelveNombre: string | null;
    FechaResolucion: Date | null;
    EstaVencida: boolean | number;
    Servicios: string;
    Repuestos: string;
}

interface FilaPrecarga {
    DiagnosticoID: number;
    ClienteID: number;
    ClienteNombre: string;
    VehiculoID: number;
    Placa: string;
    Marca: string | null;
    Modelo: string | null;
    CodigoRecepcion: string;
    ProblemasEncontrados: string | null;
    Recomendaciones: string | null;
    ManoObraEstimadaHoras: number | string | null;
    CostoEstimado: number | string | null;
    LimiteDescuentos: number | string | null;
    Servicios: string;
    Repuestos: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/*
 * Las fechas que viajan dentro de un `FOR JSON PATH` llegan **sin zona**, y tomarlas como
 * hora local corría el valor seis horas. Ver `common/fechas.ts`.
 */
const enIso = enIsoUtc;
const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

/**
 * Cotizaciones (#60 a #64).
 *
 * Todo pasa por los procedimientos de `sql/procedimientos/cotizaciones.sql` (criterio 6). El alta
 * toca **tres tablas** —la cabecera y las dos de líneas— y la transacción vive en el procedimiento,
 * como en el #53 y el #55.
 */
@Injectable()
export class CotizacionesService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService,
        /**
         * Se inyecta **sólo para reusar su traductor de errores y su tipo de respuesta**: la
         * conversión del #63 devuelve una orden, y los `THROW` de `sp_OrdenesTrabajo_Insertar`
         * —prioridad inválida, vehículo inactivo— tienen que llegar con el mismo mensaje que por la
         * otra puerta.
         */
        private readonly ordenes: OrdenesService
    ) {}

    private deFila(fila: FilaCotizacion): CotizacionRespuesta {
        /* `FOR JSON PATH` omite las claves nulas: `?? null` cierra el contrato (#47). */
        const texto = (valor: string | null | undefined): string | null => valor ?? null;

        return {
            id: fila.CotizacionID,
            codigo: fila.CodigoCotizacion,
            diagnosticoId: fila.DiagnosticoID,
            codigoRecepcion: fila.CodigoRecepcion,
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: texto(fila.Marca),
            modelo: texto(fila.Modelo),
            fechaEmision: enIso(fila.FechaEmision),
            fechaVencimiento: enIso(fila.FechaVencimiento),
            subtotal: numero(fila.Subtotal),
            impuestos: numero(fila.Impuestos),
            descuentos: numero(fila.Descuentos),
            total: numero(fila.Total),
            condiciones: texto(fila.Condiciones),
            estadoCotizacionId: fila.EstadoCotizacionID,
            estado: texto(fila.Estado),
            usuarioResuelveId: fila.UsuarioResuelveID ?? null,
            usuarioResuelveNombre: texto(fila.UsuarioResuelveNombre),
            fechaResolucion: enIso(fila.FechaResolucion),
            estaVencida: Boolean(fila.EstaVencida),
            servicios: (JSON.parse(fila.Servicios ?? '[]') as ServicioDeCotizacion[]).map((item) => ({
                id: item.id,
                servicioId: item.servicioId,
                nombre: item.nombre ?? null,
                codigoInterno: item.codigoInterno ?? null,
                horasManoObra: numero(item.horasManoObra),
                costoManoObra: numero(item.costoManoObra),
                aprobado: Boolean(item.aprobado)
            })),
            repuestos: (JSON.parse(fila.Repuestos ?? '[]') as RepuestoDeCotizacion[]).map((item) => ({
                id: item.id,
                productoId: item.productoId,
                nombre: item.nombre ?? null,
                codigoInterno: item.codigoInterno ?? null,
                cantidad: numero(item.cantidad),
                precioUnitario: numero(item.precioUnitario),
                aprobado: Boolean(item.aprobado)
            }))
        };
    }

    /** La lista, con los filtros que el #64 necesita. Las dos listas vienen anidadas. */
    async listar(filtros: FiltrosDeCotizaciones = {}): Promise<CotizacionRespuesta[]> {
        const filas: FilaCotizacion[] = await this.ejecutar('EXEC sp_Cotizaciones_Listar @0, @1, @2, @3, @4, @5, @6', [
            null,
            filtros.diagnosticoId ?? null,
            filtros.clienteId ?? null,
            filtros.vehiculoId ?? null,
            filtros.estadoCotizacionId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null
        ]);

        return filas.map((fila) => this.deFila(fila));
    }

    /**
     * El detalle (#64, criterios 4 y 6), por `sp_Cotizaciones_Obtener` — que **delega** en
     * `sp_Cotizaciones_Listar`: una sola consulta con el desglose completo y sus dos listas.
     */
    /**
     * El catálogo de estados con **los ids de la base** (#64).
     *
     * La pantalla lo necesita para el filtro por estado. Tomarlo de una constante del front hacía
     * que el filtro consultara un id que no existe.
     */
    async listarEstados(): Promise<{ id: number; nombre: string; activo: boolean }[]> {
        const filas: { Id: number; Nombre: string; Estado: boolean }[] = await this.ejecutar('EXEC sp_Cotizaciones_ListarEstados', []);

        return filas.map((fila) => ({ id: fila.Id, nombre: fila.Nombre, activo: Boolean(fila.Estado) }));
    }

    async obtener(id: number): Promise<CotizacionRespuesta> {
        const filas: FilaCotizacion[] = await this.ejecutar('EXEC sp_Cotizaciones_Obtener @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_COTIZACION_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * La precarga del criterio 1, por `sp_Cotizaciones_PrecargarDesdeDiagnostico`.
     *
     * **Valida el criterio 5 antes de precargar**, no sólo al guardar: llenarle la pantalla a alguien
     * con un diagnóstico que no se puede cotizar y rechazarlo cinco minutos después, cuando ya
     * escribió las condiciones, es la peor de las dos formas de fallar.
     *
     * Los precios que devuelve son **del catálogo vigente** y todavía no están congelados: se
     * congelan cuando la cotización se guarda con ellos.
     */
    async precargar(diagnosticoId: number): Promise<PrecargaDeCotizacion> {
        const filas: FilaPrecarga[] = await this.ejecutar('EXEC sp_Cotizaciones_PrecargarDesdeDiagnostico @0', [diagnosticoId]);

        if (filas.length === 0) {
            throw new NotFoundException('El diagnóstico no existe.');
        }

        const fila = filas[0];

        return {
            diagnosticoId: fila.DiagnosticoID,
            clienteId: fila.ClienteID,
            clienteNombre: fila.ClienteNombre,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: fila.Marca ?? null,
            modelo: fila.Modelo ?? null,
            codigoRecepcion: fila.CodigoRecepcion,
            problemasEncontrados: fila.ProblemasEncontrados ?? null,
            recomendaciones: fila.Recomendaciones ?? null,
            manoObraEstimadaHoras: numero(fila.ManoObraEstimadaHoras),
            costoEstimado: numero(fila.CostoEstimado),
            limiteDescuentos: numero(fila.LimiteDescuentos),
            servicios: (JSON.parse(fila.Servicios ?? '[]') as PrecargaDeCotizacion['servicios']).map((item) => ({
                servicioId: item.servicioId,
                nombre: item.nombre,
                codigoInterno: item.codigoInterno,
                horasSugeridas: numero(item.horasSugeridas),
                precioCatalogo: numero(item.precioCatalogo),
                porcentajeImpuesto: numero(item.porcentajeImpuesto)
            })),
            repuestos: (JSON.parse(fila.Repuestos ?? '[]') as PrecargaDeCotizacion['repuestos']).map((item) => ({
                productoId: item.productoId,
                nombre: item.nombre,
                codigoInterno: item.codigoInterno,
                cantidad: numero(item.cantidad),
                precioCatalogo: numero(item.precioCatalogo),
                porcentajeImpuesto: numero(item.porcentajeImpuesto),
                existenciaDisponible: numero(item.existenciaDisponible)
            }))
        };
    }

    /**
     * Alta por `sp_Cotizaciones_Insertar` (criterios 2 a 6).
     *
     * Las dos listas viajan como **JSON en un parámetro**, no en una llamada por renglón: así los
     * tres `INSERT` y el recálculo quedan en la misma transacción del procedimiento. Es el patrón
     * del #53 y del #55.
     *
     * **`descuentoAutorizado` lo decide la API, no el cuerpo de la petición** (criterio 3): sale de
     * los permisos que el guard ya resolvió para esta sesión. Si viniera en el DTO, cualquiera se
     * autorizaría su propio descuento mandando un `true`.
     */
    /**
     * TRV-02 (#134): quién autorizó, cuándo y con qué motivo, cuando el descuento aplicado
     * superó `LimiteDescuentos`. `sp_Cotizaciones_Recalcular` ya rechaza el descuento sin
     * autorización (50905, criterio 2); esto es sólo el rastro del criterio 3 —el permiso ya
     * lo autorizó, el "quién" y el "cuándo" los pone `Bitacoras` (`UsuarioID`, `FechaHora`)—.
     *
     * El porcentaje se recalcula acá **sólo para el texto de la auditoría**, nunca para decidir
     * si algo se permite: esa decisión ya la tomó el procedimiento antes de llegar a este punto.
     * Si la cotización quedó guardada con un descuento sobre el límite, es porque el permiso ya
     * lo autorizó — no hace falta volver a preguntar `actual.permisos`.
     */
    /** Mismo `SELECT TOP 1 ... ORDER BY ConfiguracionID` que usa `sp_Cotizaciones_Recalcular` para el límite. */
    private async obtenerLimiteDescuentos(): Promise<number> {
        const filas: { LimiteDescuentos: number | string | null }[] = await this.ejecutar(
            'SELECT TOP 1 LimiteDescuentos FROM dbo.ConfiguracionesGenerales ORDER BY ConfiguracionID',
            []
        );

        return Number(filas[0]?.LimiteDescuentos ?? 0);
    }

    private async auditarDescuentoSiHaceFalta(cotizacion: CotizacionRespuesta, motivo: string | undefined, actual: { usuarioId: number }, direccionIp: string | null): Promise<void> {
        const base = (cotizacion.subtotal ?? 0) + (cotizacion.impuestos ?? 0);
        const descuentos = cotizacion.descuentos ?? 0;
        const limite = await this.obtenerLimiteDescuentos();
        const porcentaje = base > 0 ? (descuentos * 100) / base : 0;

        if (descuentos <= 0 || porcentaje <= limite) {
            return;
        }

        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_DESCUENTO_AUTORIZADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Cotizaciones',
            registroAfectadoId: cotizacion.id,
            valoresAnteriores: JSON.stringify({ limiteDescuentos: limite }),
            valoresNuevos: JSON.stringify({ descuentos, porcentajeAplicado: Number(porcentaje.toFixed(2)) }),
            descripcion: `Cotización ${cotizacion.codigo}: descuento de ${porcentaje.toFixed(2)}% autorizado sobre el límite de ${limite}%. Motivo: ${motivo?.trim() || 'sin indicar'}.`
        });
    }

    async crear(datos: CrearCotizacionDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<CotizacionRespuesta> {
        const filas: FilaCotizacion[] = await this.ejecutar('EXEC sp_Cotizaciones_Insertar @0, @1, @2, @3, @4, @5, @6', [
            datos.diagnosticoId,
            datos.fechaVencimiento ?? null,
            datos.condiciones?.trim() || null,
            datos.descuentos ?? 0,
            datos.servicios && datos.servicios.length > 0 ? JSON.stringify(datos.servicios) : null,
            datos.repuestos && datos.repuestos.length > 0 ? JSON.stringify(datos.repuestos) : null,
            actual.permisos.includes(PERMISO_APLICAR_DESCUENTO) ? 1 : 0
        ]);

        const creada = this.deFila(filas[0]);

        /*
         * Auditoría best-effort, como el resto del proyecto salvo la aprobación del #57: acá el
         * «quién y cuándo» de la resolución tiene columnas propias en `Cotizaciones`
         * (`UsuarioResuelveID`, `FechaResolucion`) y las escribe el #62, así que perder este registro
         * no deja el documento sin responsable.
         *
         * Lo que sí queda anotado es **el descuento**: es el dato que el criterio 3 protege.
         */
        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Cotizaciones',
            registroAfectadoId: creada.id,
            valoresNuevos: JSON.stringify({ codigo: creada.codigo, total: creada.total, descuentos: creada.descuentos, servicios: creada.servicios.length, repuestos: creada.repuestos.length }),
            descripcion: `Cotización ${creada.codigo} generada desde el diagnóstico ${creada.diagnosticoId}.`
        });

        await this.auditarDescuentoSiHaceFalta(creada, datos.motivoAutorizacionDescuento, actual, direccionIp);

        return creada;
    }

    /**
     * Edición por `sp_Cotizaciones_Actualizar` (#61, criterios 1, 2, 4 y 6).
     *
     * El procedimiento valida **primero el estado**: una cotización resuelta no se modifica, y ese
     * rechazo llega como 409 con el literal del criterio 4.
     *
     * Las dos listas se mandan **completas o no se mandan**: `undefined` las deja como están y `[]`
     * las vacía. Y los precios que van en ellas se guardan **tal cual**: el procedimiento no vuelve
     * a leer el catálogo, o editar una cantidad «refrescaría» de paso el precio y rompería la
     * trazabilidad que el #47 verifica.
     *
     * La modificación se audita porque una cotización es el documento que el cliente firma: saber
     * que alguien le cambió el descuento después de que la vio importa.
     */
    async actualizar(id: number, cambios: ActualizarCotizacionDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<CotizacionRespuesta> {
        const anterior = await this.obtener(id);

        /** `undefined` → NULL (no tocar la lista); un arreglo → JSON, incluido `[]` (vaciarla). */
        const lista = (valor: unknown[] | undefined): string | null => (valor === undefined ? null : JSON.stringify(valor));

        const filas: FilaCotizacion[] = await this.ejecutar('EXEC sp_Cotizaciones_Actualizar @0, @1, @2, @3, @4, @5, @6', [
            id,
            cambios.fechaVencimiento ?? null,
            cambios.condiciones === undefined ? null : cambios.condiciones.trim(),
            cambios.descuentos ?? null,
            lista(cambios.servicios),
            lista(cambios.repuestos),
            actual.permisos.includes(PERMISO_APLICAR_DESCUENTO) ? 1 : 0
        ]);

        const actualizada = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_MODIFICACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Cotizaciones',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ total: anterior.total, descuentos: anterior.descuentos, servicios: anterior.servicios.length, repuestos: anterior.repuestos.length }),
            valoresNuevos: JSON.stringify({ total: actualizada.total, descuentos: actualizada.descuentos, servicios: actualizada.servicios.length, repuestos: actualizada.repuestos.length }),
            descripcion: `Cotización ${actualizada.codigo} modificada.`
        });

        await this.auditarDescuentoSiHaceFalta(actualizada, cambios.motivoAutorizacionDescuento, actual, direccionIp);

        return actualizada;
    }

    /**
     * Envío al cliente (#61, criterios 3, 5 y 6), por `sp_Cotizaciones_RegistrarEnvio`.
     *
     * **La bitácora va en la misma transacción que el cambio de estado**, y con
     * `registrarObligatorio` en vez de `registrar`. Es la excepción a la regla del proyecto, por el
     * mismo motivo que el #57: la **fecha de envío que el criterio 3 pide registrar sólo existe
     * ahí**, porque `Cotizaciones` no tiene columna `FechaEnvio`.
     *
     * Si el registro se perdiera, quedaría una cotización «enviada» sin saber cuándo ni por quién —
     * y el criterio 5 pide que un envío fallido **mantenga el estado anterior**, que es exactamente
     * lo que hace el `ROLLBACK` de esta transacción.
     *
     * **No manda ningún correo.** Ver `mensajes.ts` y `docs/DUDAS-41-65.md`.
     */
    async registrarEnvio(id: number, usuarioId: number, direccionIp: string | null): Promise<CotizacionRespuesta> {
        const anterior = await this.obtener(id);

        return this.dataSource.transaction(async (manager) => {
            let filas: FilaCotizacion[];

            try {
                filas = (await manager.query('EXEC sp_Cotizaciones_RegistrarEnvio @0', [id])) as FilaCotizacion[];
            } catch (error) {
                /* Por el `manager` y no por `ejecutar`, o el `UPDATE` quedaría fuera de la transacción. */
                throw this.traducir(error);
            }

            const enviada = this.deFila(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_ENVIO,
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'Cotizaciones',
                    registroAfectadoId: id,
                    valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
                    valoresNuevos: JSON.stringify({ estado: enviada.estado }),
                    descripcion: `Cotización ${enviada.codigo} enviada al cliente. Total: ${enviada.total ?? 'sin definir'}.`
                },
                manager
            );

            return enviada;
        });
    }

    /**
     * Resolución (#62, criterios 1 a 6), por `sp_Cotizaciones_RegistrarResolucion` — **uno para las
     * tres operaciones**, que es lo que el criterio 6 nombra.
     *
     * **La bitácora es best-effort acá**, al contrario del #57 y del envío del #61: `Cotizaciones`
     * tiene `UsuarioResuelveID` y `FechaResolucion`, así que el «quién y cuándo» del criterio 2
     * queda **en la tabla** y perder el registro no deja la resolución sin responsable. La bitácora
     * es auditoría *además* del dato.
     *
     * El `usuarioId` viaja al procedimiento porque es él quien escribe `UsuarioResuelveID`: el ORM no
     * emite `UPDATE` (criterio 6).
     */
    async resolver(id: number, datos: ResolverCotizacionDto, actual: { usuarioId: number }, direccionIp: string | null): Promise<CotizacionRespuesta> {
        const anterior = await this.obtener(id);

        const filas: FilaCotizacion[] = await this.ejecutar('EXEC sp_Cotizaciones_RegistrarResolucion @0, @1, @2, @3, @4, @5, @6', [
            id,
            datos.tipo,
            actual.usuarioId,
            /* Sólo se leen en `'parcial'`; se mandan igual para no ramificar la llamada. */
            datos.servicios && datos.servicios.length > 0 ? JSON.stringify(datos.servicios) : null,
            datos.repuestos && datos.repuestos.length > 0 ? JSON.stringify(datos.repuestos) : null,
            datos.motivo?.trim() || null,
            datos.confirmaVencida ? 1 : 0
        ]);

        const resuelta = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_RESOLUCION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Cotizaciones',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ estado: anterior.estado }),
            valoresNuevos: JSON.stringify({
                estado: resuelta.estado,
                serviciosAprobados: resuelta.servicios.filter((linea) => linea.aprobado).length,
                repuestosAprobados: resuelta.repuestos.filter((linea) => linea.aprobado).length
            }),
            /* El motivo del rechazo **sólo queda acá**: `Cotizaciones` no tiene columna para él. */
            descripcion:
                datos.tipo === 'rechazo'
                    ? `Cotización ${resuelta.codigo} rechazada. Motivo: ${datos.motivo?.trim() ?? 'sin indicar'}`
                    : `Cotización ${resuelta.codigo}: ${resuelta.estado}.`
        });

        return resuelta;
    }

    /**
     * Conversión en orden de trabajo (#63, criterios 1 a 6), por
     * `sp_Cotizaciones_ConvertirEnOrden`.
     *
     * **Devuelve la orden creada**, no la cotización: el criterio 5 redirige a su detalle.
     *
     * El procedimiento **no inserta**: llama a `sp_OrdenesTrabajo_Insertar` (#65), que es el único
     * que escribe en `OrdenesTrabajo`. Por eso los errores se traducen con **los dos traductores**:
     * los `509xx` son de este módulo y los `510xx` del de órdenes.
     */
    async convertirEnOrden(id: number, datos: ConvertirCotizacionDto, usuarioId: number, direccionIp: string | null): Promise<OrdenRespuesta> {
        const cotizacion = await this.obtener(id);

        let filas: unknown[];

        try {
            filas = (await this.dataSource.query('EXEC sp_Cotizaciones_ConvertirEnOrden @0, @1, @2, @3, @4', [
                id,
                usuarioId,
                datos.prioridad ?? 'Media',
                datos.fechaEstimadaEntrega,
                datos.observaciones?.trim() || null
            ])) as unknown[];
        } catch (error) {
            /*
             * Primero el traductor de órdenes —los `510xx`—: si no lo reconoce devuelve el error tal
             * cual y el de cotizaciones se encarga de los `509xx`. Al revés, un `51001` caería en el
             * `return error` de este módulo y llegaría como 500 con el texto crudo del motor.
             */
            const deOrdenes = this.traducirDeOrdenes(error);

            throw deOrdenes === error ? this.traducir(error) : deOrdenes;
        }

        /* El procedimiento devuelve la fila de la orden, con la misma forma que `sp_OrdenesTrabajo_Listar`. */
        const orden = this.deFilaDeOrden(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CONVERSION,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'OrdenesTrabajo',
            registroAfectadoId: orden.id,
            valoresAnteriores: JSON.stringify({ cotizacion: cotizacion.codigo, estado: cotizacion.estado }),
            valoresNuevos: JSON.stringify({ orden: orden.codigo, servicios: orden.servicios.length, repuestos: orden.repuestos.length }),
            descripcion: `Cotización ${cotizacion.codigo} convertida en la orden ${orden.codigo}.`
        });

        return orden;
    }

    /** El traductor del módulo de órdenes, para los `THROW` de `sp_OrdenesTrabajo_Insertar`. */
    private traducirDeOrdenes(error: unknown): unknown {
        return (this.ordenes as unknown as { traducir(error: unknown): unknown }).traducir(error);
    }

    /**
     * La fila de orden que devuelve el procedimiento de conversión, mapeada con el **mismo** código
     * que usa el módulo de órdenes: si se duplicara el mapeo, la misma orden se vería distinta según
     * por dónde se pidió.
     */
    private deFilaDeOrden(fila: unknown): OrdenRespuesta {
        return (this.ordenes as unknown as { deFila(fila: unknown): OrdenRespuesta }).deFila(fila);
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde.
     *
     * Separado de `ejecutar` por lo mismo que en el #57: el #62 corre su sentencia por el `manager`
     * de una transacción y necesita la misma traducción.
     */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 50901) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (numero === 50902) {
            return new NotFoundException(MENSAJE_COTIZACION_INEXISTENTE);
        }

        /*
         * Criterio 3. **409 y no 400 ni 403**: el monto está bien formado, así que no es un error de
         * validación; y no es un 403 porque **el endpoint sí le corresponde** a quien lo llamó —lo
         * que falta es una autorización adicional sobre *este* descuento, no el acceso a generar
         * cotizaciones. Un 403 haría que el front lo tratara como sesión sin permiso.
         *
         * El mensaje del procedimiento se pasa tal cual porque trae **el porcentaje y el límite
         * medidos**: «supera el límite» sin decir cuánto obliga a adivinar cuánto bajar.
         */
        if (numero === 50905) {
            return new ConflictException(message ?? MENSAJE_DESCUENTO_NO_AUTORIZADO);
        }

        /*
         * Criterio 4 del #61. **409 y no 400**: el dato está bien formado, el conflicto es con la
         * situación de la cotización. El mensaje del procedimiento se pasa tal cual porque distingue
         * «ya resuelta» de «vencida», que no son lo mismo.
         */
        if (numero === 50903) {
            return new ConflictException(message ?? MENSAJE_NO_MODIFICABLE);
        }

        /* El envío de una cotización cuyo vencimiento ya pasó. */
        if (numero === 50904) {
            return new ConflictException(message ?? 'La cotización ya venció.');
        }

        /*
         * Criterio 4 del #62. **409 y no 400**: no es un dato mal formado, es una advertencia que
         * espera confirmación. El front la reconoce por el literal y vuelve a llamar con
         * `confirmaVencida`.
         */
        /* Criterio 3 del #63. **409**: el documento está bien, lo que falta es que esté aprobado. */
        if (numero === 50908) {
            return new ConflictException(message ?? MENSAJE_SOLO_APROBADA);
        }

        /*
         * Validación previa al alta (revisión general en vivo, post #121-#136): un
         * `servicioId`/`productoId` inválido en la lista de líneas de una cotización nueva
         * desaparecía en silencio (mismo bug ya corregido en Diagnósticos). **400, no 409**: es un
         * dato mal formado, no un documento en un estado inesperado — mismo criterio que usa
         * Diagnósticos para su equivalente (50805 → `BadRequestException`).
         */
        if (numero === 50910) {
            return new BadRequestException(message);
        }

        /*
         * Criterio 4 del #63. El mensaje del procedimiento se pasa tal cual porque **trae el código
         * de la orden existente**, que es lo que la pantalla necesita para ofrecer abrirla.
         */
        if (numero === 50909) {
            return new ConflictException(message ?? MENSAJE_YA_TIENE_ORDEN);
        }

        if (numero === 50907) {
            return new ConflictException(message ?? MENSAJE_VENCIDA);
        }

        if (numero === 50906) {
            return new ConflictException(message ?? 'Falta configurar el catálogo de estados de cotización.');
        }

        /*
         * Criterio 5 del #60 y criterio 3 del #58: el diagnóstico no está aprobado o está rechazado.
         * Lo lanza `sp_Diagnosticos_ValidarCotizable`, que es del módulo de diagnósticos; el mapeo se
         * repite acá porque el error llega por **este** endpoint y el servicio de diagnósticos no
         * está en la cadena.
         */
        if (numero === 50811) {
            return new ConflictException(message ?? 'Solo se puede cotizar un diagnóstico aprobado.');
        }

        if (numero === 50802) {
            return new NotFoundException('El diagnóstico no existe.');
        }

        return error;
    }
}
