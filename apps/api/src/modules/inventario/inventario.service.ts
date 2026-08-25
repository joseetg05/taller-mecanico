import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarBodegaDto, CambiarEstadoBodegaDto, CrearBodegaDto } from './dto/bodega.dto';
import { RegistrarMovimientoDto } from './dto/movimiento.dto';
import { RegistrarAjusteDto, RegistrarDanioDto } from './dto/ajuste.dto';
import { AutorizarNegativoDto } from './dto/autorizar-negativo.dto';
import { RegistrarTrasladoDto } from './dto/traslado.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_AJUSTE,
    ACCION_AUTORIZACION_NEGATIVO,
    ACCION_TRASLADO,
    ACCION_BODEGA_ALTA,
    ACCION_DANIO,
    ACCION_MOVIMIENTO,
    ACCION_BODEGA_ESTADO,
    ACCION_BODEGA_MODIFICACION,
    MENSAJE_BODEGA_CON_EXISTENCIAS,
    MENSAJE_BODEGA_INEXISTENTE,
    MENSAJE_NOMBRE_REPETIDO,
    MENSAJE_CANTIDAD_INVALIDA,
    MENSAJE_EXISTENCIA_NEGATIVA,
    MENSAJE_NOMBRE_REQUERIDO,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MENSAJE_PRODUCTO_INVALIDO,
    MENSAJE_TIPO_INVALIDO,
    MENSAJE_AJUSTE_CERO,
    MENSAJE_FALTA_TIPO_AJUSTE,
    MENSAJE_BODEGA_INACTIVA,
    MENSAJE_CANTIDAD_TRASLADO_INVALIDA,
    MENSAJE_MISMA_BODEGA,
    MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_NOTIFICACION_INEXISTENTE,
    MENSAJE_ORIGEN_SIN_EXISTENCIA,
    MENSAJE_USE_TRASLADO,
    MODULO_BITACORA,
    PERMISO_AUTORIZAR_NEGATIVO
} from './mensajes';

/**
 * Una bodega (#86).
 *
 * **Sin `descripcion`**: la columna no existe (§2.a). Y las tres cuentas no son decorativas — son las
 * que hacen que la pantalla pueda explicar sus propias reglas:
 *
 * - `productosConExistencia` es la del criterio 3, y cuenta **sólo los mayores que cero**;
 * - `tieneMovimientos` es la del criterio 4, y por eso el borrado **no se ofrece**;
 * - `productosPredeterminados` avisa de un efecto que el criterio no menciona: desactivar una bodega
 *   que es la predeterminada de algún producto deja al consumo del #70 sin bodega de salida.
 */
export interface BodegaRespuesta {
    id: number;
    nombre: string;
    ubicacion: string | null;
    activo: boolean;
    productosConExistencia: number;
    unidadesEnExistencia: number;
    tieneMovimientos: boolean;
    productosPredeterminados: number;
}

/** Un tipo de movimiento (#87, criterio 2). **El id es el signo** (§2.a), así que sale del servidor. */
export interface TipoDeMovimiento {
    tipoMovimientoId: number;
    nombre: string;
    /** `+1` entrada, `-1` salida, `0` el traslado —que son **dos** movimientos y va por el #89—. */
    signo: number;
    disponibleEnAltaGeneral: boolean;
}

/** Un movimiento registrado (#87, criterio 1: los once datos). */
export interface MovimientoRespuesta {
    id: number;
    productoId: number;
    producto: string;
    codigoProducto: string;
    bodegaId: number;
    bodega: string;
    tipoMovimientoId: number;
    tipoMovimiento: string;
    signo: number;
    cantidad: number | null;
    fechaHora: string | null;
    usuarioId: number;
    usuario: string | null;
    documentoReferencia: string | null;
    /** Siempre llenas, aunque la columna admita nulos: son la trazabilidad por la que existe la tabla. */
    existenciaAnterior: number | null;
    existenciaPosterior: number | null;
    observaciones: string | null;
}

/** La existencia de un producto en una bodega (#87, criterio 5). */
export interface ExistenciaRespuesta {
    productoId: number;
    producto: string;
    codigoProducto: string;
    existenciaMinima: number | null;
    bodegaId: number;
    bodega: string;
    existenciaActual: number;
    bajoMinimo: boolean;
}

export interface FiltrosDeMovimientos {
    productoId?: number;
    bodegaId?: number;
    tipoMovimientoId?: number;
    /** Días del taller (`2026-08-20`), no instantes: el procedimiento traduce el borde a UTC. */
    desde?: string;
    hasta?: string;
}

interface FilaMovimiento {
    MovInventarioID: number;
    ProductoID: number;
    Producto: string;
    CodigoProducto: string;
    BodegaID: number;
    Bodega: string;
    TipoMovInventarioID: number;
    TipoMovimiento: string;
    Signo: number;
    Cantidad: number | string | null;
    FechaHora: Date | null;
    UsuarioID: number;
    Usuario: string | null;
    DocumentoReferencia: string | null;
    ExistenciaAnterior: number | string | null;
    ExistenciaPosterior: number | string | null;
    Observaciones: string | null;
}

/**
 * El cuadre de integridad del criterio 3 del #92, **una entrada por bodega con movimientos**.
 *
 * La comparación es por **producto y bodega** y no por producto: `ExistenciaPosterior` es de la bodega
 * del movimiento, así que contra la suma de todas daría un descuadre falso en cuanto haya dos.
 */
export interface CuadreDeKardex {
    bodegaId: number;
    bodega: string;
    existenciaSegunKardex: number;
    existenciaActual: number;
    diferencia: number;
    cuadra: boolean;
}

/** La respuesta del kardex (#92): la página de movimientos más el cuadre y el total. */
export interface KardexDeProducto {
    total: number;
    pagina: number;
    tamanioPagina: number;
    /** Vacío mientras el producto no tenga movimientos. Todo `cuadra: true` es lo esperable. */
    cuadre: CuadreDeKardex[];
    movimientos: MovimientoRespuesta[];
}

export interface FiltrosDeKardex {
    productoId: number;
    bodegaId?: number;
    tipoMovimientoId?: number;
    desde?: string;
    hasta?: string;
    pagina?: number;
    tamanioPagina?: number;
    sinPaginar?: boolean;
}

/**
 * Una fila del listado de productos bajo mínimo (#91, criterio 5).
 *
 * `proveedorSugerido*` y no «principal»: el esquema no tiene con qué decir cuál es el principal
 * —`ProductosXProveedores` es `(ProductoID, ProveedorID, PrecioCompra)` y nada más—, así que el
 * procedimiento devuelve el de **menor precio de compra**. Los tres campos son nulos mientras la
 * tabla de proveedores esté vacía (hasta el #94/#95); **eso no es un error**.
 */
export interface ProductoBajoMinimo {
    productoId: number;
    codigoInterno: string;
    nombre: string;
    existenciaActual: number;
    existenciaMinima: number;
    diferencia: number;
    proveedorSugeridoId: number | null;
    proveedorSugerido: string | null;
    proveedorSugeridoPrecio: number | null;
}

/**
 * Una alerta de existencia mínima (#90, criterio 5).
 *
 * `UsuarioDestinoID` es **una sola columna**, así que no hay notificación «por rol»: la alerta se genera
 * **una por usuario con `inventario/consultar`**. Es una limitación del esquema, no una decisión.
 */
export interface AlertaDeInventario {
    id: number;
    tipo: string;
    mensaje: string;
    tablaReferencia: string | null;
    registroReferenciaId: number | null;
    fechaGeneracion: string | null;
    leida: boolean;
}

interface FilaBodega {
    BodegaID: number;
    Nombre: string;
    Ubicacion: string | null;
    Estado: boolean;
    ProductosConExistencia: number;
    UnidadesEnExistencia: number | string;
    TieneMovimientos: boolean;
    ProductosPredeterminados: number;
}

const numero = (valor: number | string | null | undefined): number | null => (valor === null || valor === undefined ? null : Number(valor));

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Inventario — bodegas (#86).
 *
 * Todo pasa por `sql/procedimientos/inventario.sql` (criterio 6). **`ExistenciasProductos` es la verdad
 * sobre dónde está un producto**; `Productos.BodegaID` es sólo la bodega por omisión. La decisión está
 * escrita en el encabezado de ese archivo para que el #87 al #90 no la tomen de otra forma.
 */
@Injectable()
export class InventarioService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    protected deFila(fila: FilaBodega): BodegaRespuesta {
        return {
            id: fila.BodegaID,
            nombre: fila.Nombre,
            ubicacion: fila.Ubicacion ?? null,
            activo: Boolean(fila.Estado),
            productosConExistencia: Number(fila.ProductosConExistencia ?? 0),
            unidadesEnExistencia: Number(fila.UnidadesEnExistencia ?? 0),
            tieneMovimientos: Boolean(fila.TieneMovimientos),
            productosPredeterminados: Number(fila.ProductosPredeterminados ?? 0)
        };
    }

    async listarBodegas(): Promise<BodegaRespuesta[]> {
        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Listar @0', [null]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtenerBodega(id: number): Promise<BodegaRespuesta> {
        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_BODEGA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    async crearBodega(datos: CrearBodegaDto, usuarioId: number, direccionIp: string | null): Promise<BodegaRespuesta> {
        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Insertar @0, @1, @2', [
            datos.nombre.trim(),
            datos.ubicacion?.trim() || null,
            datos.activo === undefined ? 1 : datos.activo ? 1 : 0
        ]);

        const bodega = this.deFila(filas[0]);

        /* Best-effort: la bodega tiene su fila, así que el dato no vive sólo en la bitácora (§7.4). */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_BODEGA_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Bodegas',
            registroAfectadoId: bodega.id,
            valoresNuevos: JSON.stringify({ nombre: bodega.nombre, ubicacion: bodega.ubicacion, activo: bodega.activo }),
            descripcion: `Bodega ${bodega.nombre} creada.`
        });

        return bodega;
    }

    /** **Parcial**: lo que no viaja no se toca; `null` o `''` borran la ubicación (patrón del #45). */
    async actualizarBodega(id: number, cambios: ActualizarBodegaDto, usuarioId: number, direccionIp: string | null): Promise<BodegaRespuesta> {
        const anterior = await this.obtenerBodega(id);

        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_Actualizar @0, @1, @2, @3', [
            id,
            cambios.nombre?.trim() || null,
            typeof cambios.ubicacion === 'string' && cambios.ubicacion.trim() !== '' ? cambios.ubicacion.trim() : null,
            cambios.ubicacion === null || cambios.ubicacion === '' ? 1 : 0
        ]);

        const bodega = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_BODEGA_MODIFICACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Bodegas',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ nombre: anterior.nombre, ubicacion: anterior.ubicacion }),
            valoresNuevos: JSON.stringify({ nombre: bodega.nombre, ubicacion: bodega.ubicacion }),
            descripcion: `Bodega ${bodega.nombre} modificada.`
        });

        return bodega;
    }

    /**
     * Criterio 3 del #86.
     *
     * La regla —no desactivar con existencias— vive en el procedimiento, no acá: un `curl` pasa por el
     * mismo camino. Y **el número de productos no va dentro del literal**: el criterio exige el texto
     * fijo *y* «indicar cuántos», así que el conteo viaja en la respuesta y la pantalla lo muestra
     * aparte. Es lo mismo que el #38 hizo con los vehículos del cliente.
     */
    async cambiarEstadoBodega(id: number, datos: CambiarEstadoBodegaDto, usuarioId: number, direccionIp: string | null): Promise<BodegaRespuesta> {
        const anterior = await this.obtenerBodega(id);

        const filas: FilaBodega[] = await this.ejecutar('EXEC sp_Bodegas_CambiarEstado @0, @1', [id, datos.activo ? 1 : 0]);

        const bodega = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_BODEGA_ESTADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Bodegas',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ activo: anterior.activo }),
            valoresNuevos: JSON.stringify({ activo: bodega.activo }),
            descripcion: `Bodega ${bodega.nombre}: ${bodega.activo ? 'activada' : 'desactivada'}.`
        });

        return bodega;
    }

    /**
     * Los nueve tipos (#87, criterio 2), **desde el servidor**.
     *
     * §11.5 de la guía, con un motivo extra: **los ids son el signo** del movimiento (§2.a), así que una
     * lista escrita en el front podría convertir una compra en una salida.
     */
    async listarTiposDeMovimiento(): Promise<TipoDeMovimiento[]> {
        const filas: { TipoMovInventarioID: number; Nombre: string; Signo: number; DisponibleEnAltaGeneral: boolean }[] = await this.ejecutar(
            'EXEC sp_TiposMovimientosInventario_Listar',
            []
        );

        return filas.map((fila) => ({
            tipoMovimientoId: fila.TipoMovInventarioID,
            nombre: fila.Nombre,
            signo: Number(fila.Signo),
            disponibleEnAltaGeneral: Boolean(fila.DisponibleEnAltaGeneral)
        }));
    }

    async listarMovimientos(filtros: FiltrosDeMovimientos = {}): Promise<MovimientoRespuesta[]> {
        const filas: FilaMovimiento[] = await this.ejecutar('EXEC sp_MovimientosInventario_Listar @0, @1, @2, @3, @4, @5', [
            null,
            filtros.productoId ?? null,
            filtros.bodegaId ?? null,
            filtros.tipoMovimientoId ?? null,
            /*
             * Los días viajan **como los mandó la pantalla**: el procedimiento traduce el borde del día
             * del taller a UTC con `AT TIME ZONE`. Normalizarlos acá también los correría dos veces.
             */
            filtros.desde ?? null,
            filtros.hasta ?? null
        ]);

        return filas.map((fila) => this.deFilaMovimiento(fila));
    }

    /** El mapeo de un movimiento, en un solo lugar: lo usan la lectura, el alta, el ajuste y la baja. */
    protected deFilaMovimiento(fila: FilaMovimiento): MovimientoRespuesta {
        return {
            id: fila.MovInventarioID,
            productoId: fila.ProductoID,
            producto: fila.Producto,
            codigoProducto: fila.CodigoProducto,
            bodegaId: fila.BodegaID,
            bodega: fila.Bodega,
            tipoMovimientoId: fila.TipoMovInventarioID,
            tipoMovimiento: fila.TipoMovimiento,
            signo: Number(fila.Signo),
            cantidad: numero(fila.Cantidad),
            /* §11.3 de la guía: toda fecha que sale de la base pasa por `enIsoUtc`. */
            fechaHora: enIsoUtc(fila.FechaHora),
            usuarioId: fila.UsuarioID,
            usuario: fila.Usuario ?? null,
            documentoReferencia: fila.DocumentoReferencia ?? null,
            existenciaAnterior: numero(fila.ExistenciaAnterior),
            existenciaPosterior: numero(fila.ExistenciaPosterior),
            observaciones: fila.Observaciones ?? null
        };
    }

    async listarExistencias(productoId?: number, bodegaId?: number): Promise<ExistenciaRespuesta[]> {
        const filas: {
            ProductoID: number;
            Producto: string;
            CodigoProducto: string;
            ExistenciaMinima: number | string | null;
            BodegaID: number;
            Bodega: string;
            ExistenciaActual: number | string;
            BajoMinimo: boolean;
        }[] = await this.ejecutar('EXEC sp_ExistenciasProductos_Listar @0, @1', [productoId ?? null, bodegaId ?? null]);

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            producto: fila.Producto,
            codigoProducto: fila.CodigoProducto,
            existenciaMinima: numero(fila.ExistenciaMinima),
            bodegaId: fila.BodegaID,
            bodega: fila.Bodega,
            existenciaActual: Number(fila.ExistenciaActual ?? 0),
            bajoMinimo: Boolean(fila.BajoMinimo)
        }));
    }

    /**
     * Registro de un movimiento (#87, criterios 1, 3, 4 y 6).
     *
     * **La autorización del criterio 4 sale de los permisos de la sesión**, no del cuerpo: si el front
     * mandara la marca y la API la pasara tal cual, el control no existiría (§2.c).
     *
     * El procedimiento hace el resto —candado, `MERGE`, existencia anterior y posterior, rechazo del
     * negativo, rechazo del traslado— en **una** transacción. Acá no hay ni un `UPDATE`.
     *
     * La bitácora es best-effort: `MovimientosInventario` **es** el registro —guarda usuario, fecha,
     * anterior y posterior—, así que perder la fila de auditoría no deja el movimiento sin responsable
     * (§7.4 de la guía). Aun así se escribe, y con la existencia negativa marcada cuando ocurre: es una
     * anomalía que alguien va a tener que explicar.
     */
    async registrarMovimiento(
        datos: RegistrarMovimientoDto,
        actual: { usuarioId: number; permisos: string[] },
        direccionIp: string | null
    ): Promise<MovimientoRespuesta> {
        const permiteNegativo = actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO);

        await this.ejecutar('EXEC sp_MovimientosInventario_Insertar @0, @1, @2, @3, @4, @5, @6, @7', [
            datos.productoId,
            datos.bodegaId,
            datos.tipoMovimientoId,
            datos.cantidad,
            actual.usuarioId,
            datos.documentoReferencia?.trim() || null,
            datos.observaciones?.trim() || null,
            permiteNegativo ? 1 : 0
        ]);

        /*
         * El procedimiento no devuelve la fila —su contrato es el `OUTPUT`, que el driver de TypeORM no
         * expone—, así que se lee el último movimiento de ese producto y bodega. Es seguro porque la
         * lectura ordena por id descendente y el `INSERT` acaba de ocurrir en esta misma conexión.
         */
        const movimientos = await this.listarMovimientos({ productoId: datos.productoId, bodegaId: datos.bodegaId });
        const movimiento = movimientos[0];

        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_MOVIMIENTO,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'MovimientosInventario',
            registroAfectadoId: movimiento?.id ?? 0,
            valoresNuevos: JSON.stringify({
                producto: movimiento?.producto,
                bodega: movimiento?.bodega,
                tipo: movimiento?.tipoMovimiento,
                cantidad: movimiento?.cantidad,
                existenciaAnterior: movimiento?.existenciaAnterior,
                existenciaPosterior: movimiento?.existenciaPosterior,
                /* Una existencia negativa autorizada es una anomalía: queda marcada. */
                existenciaNegativa: (movimiento?.existenciaPosterior ?? 0) < 0
            }),
            descripcion: `${movimiento?.tipoMovimiento ?? 'Movimiento'} de ${movimiento?.cantidad ?? 0} en ${movimiento?.bodega ?? ''}: ${movimiento?.existenciaAnterior ?? 0} -> ${movimiento?.existenciaPosterior ?? 0}.`
        });

        return movimiento;
    }

    /**
     * Ajuste de inventario (#88, criterios 1, 4, 5 y 6).
     *
     * **La transacción la abre el servicio**, y es deliberado: la bitácora del criterio 4 tiene que caer
     * junto con el movimiento, y la bitácora la escribe la API —el usuario y la IP los conoce la
     * petición, no la base—. El procedimiento ve `@@TRANCOUNT > 0` y no abre otra.
     *
     * **Obligatoria y no best-effort**, con un matiz honesto: `MovimientosInventario` **ya guarda** el
     * usuario, la fecha, la anterior y la posterior, así que el dato existe en otro lado y podría
     * argumentarse best-effort. Se elige obligatoria porque **un ajuste es justamente la operación que
     * alguien podría usar para tapar un faltante**, y la bitácora es donde eso se mira.
     */
    async registrarAjuste(datos: RegistrarAjusteDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<MovimientoRespuesta> {
        return this.registrarConAuditoria(
            'EXEC sp_MovimientosInventario_RegistrarAjuste @0, @1, @2, @3, @4, @5',
            [datos.productoId, datos.bodegaId, datos.cantidad, actual.usuarioId, datos.motivo.trim(), actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0],
            { productoId: datos.productoId, bodegaId: datos.bodegaId, motivo: datos.motivo.trim() },
            ACCION_AJUSTE,
            actual.usuarioId,
            direccionIp
        );
    }

    /** Baja por producto dañado (#88, criterios 3, 4 y 6). Mismo camino, otro tipo de movimiento. */
    async registrarDanio(datos: RegistrarDanioDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<MovimientoRespuesta> {
        return this.registrarConAuditoria(
            'EXEC sp_MovimientosInventario_RegistrarDanio @0, @1, @2, @3, @4, @5',
            [datos.productoId, datos.bodegaId, datos.cantidad, actual.usuarioId, datos.motivo.trim(), actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0],
            { productoId: datos.productoId, bodegaId: datos.bodegaId, motivo: datos.motivo.trim() },
            ACCION_DANIO,
            actual.usuarioId,
            direccionIp
        );
    }

    /**
     * El camino común del ajuste y la baja: **una transacción, el movimiento y la bitácora obligatoria**.
     *
     * Está en un solo lugar porque las dos operaciones se diferencian en un procedimiento y un nombre de
     * acción; duplicar el manejo de la transacción sería la forma más fácil de que una de las dos
     * terminara siendo best-effort sin que nadie lo notara.
     */
    /**
     * Autoriza una salida que deja la existencia en negativo (#93, criterios 3, 4 y 5).
     *
     * **Tres cosas que no son obvias:**
     *
     * 1. **La bitácora es obligatoria y transaccional** (§7.4). A diferencia del consumo del #70 —donde
     *    es best-effort porque `MovimientosInventario` ya guarda quién, cuándo y cuánto—, acá el dato
     *    que no vive en ninguna otra parte es **que esto fue una excepción y por qué se concedió**. Si
     *    la bitácora falla, la existencia no se mueve: es el criterio 5.
     * 2. **Se distingue por `Accion`, no por `TipoOperacion`.** El documento pide un `TipoOperacion` que
     *    la distinga, pero `Bitacoras` tiene un `CHECK` que sólo admite `INSERT`/`UPDATE`/`DELETE`/`NULL`
     *    — la base manda (§4.2).
     * 3. **El procedimiento delega**: no escribe existencias por su cuenta, llama a `_Insertar`, que
     *    sigue siendo el único escritor de `ExistenciasProductos`.
     */
    async autorizarNegativo(datos: AutorizarNegativoDto, usuarioId: number, direccionIp: string | null): Promise<MovimientoRespuesta> {
        const motivo = datos.motivo.trim();

        if (!motivo) {
            throw new BadRequestException(MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO);
        }

        return this.dataSource.transaction(async (manager) => {
            try {
                await manager.query('EXEC sp_MovimientosInventario_AutorizarNegativo @0, @1, @2, @3, @4, @5, @6', [
                    datos.productoId,
                    datos.bodegaId,
                    datos.tipoMovimientoId,
                    datos.cantidad,
                    usuarioId,
                    motivo,
                    datos.documentoReferencia?.trim() || null
                ]);
            } catch (error) {
                /* `traducir` y no `ejecutar`: la sentencia va por el `manager` de la transacción. */
                throw this.traducir(error);
            }

            const filas = (await manager.query('EXEC sp_MovimientosInventario_Listar @0, @1, @2, @3, @4, @5', [
                null,
                datos.productoId,
                datos.bodegaId,
                null,
                null,
                null
            ])) as FilaMovimiento[];

            const movimiento = this.deFilaMovimiento(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_AUTORIZACION_NEGATIVO,
                    /*
                     * `UPDATE`, no `INSERT` — hallazgo de la revisión general en vivo: con
                     * `ValoresAnteriores` poblado, `CH_Bitacoras_CoherenciaValores` exige `UPDATE`
                     * (un `INSERT` exige que `ValoresAnteriores` sea `NULL`); mandar `INSERT` acá
                     * rompía con un 500 crudo en cada intento real. Lo que distingue la excepción
                     * sigue siendo `accion`, no `TipoOperacion`.
                     */
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'MovimientosInventario',
                    registroAfectadoId: movimiento.id,
                    valoresAnteriores: JSON.stringify({ existencia: movimiento.existenciaAnterior }),
                    valoresNuevos: JSON.stringify({
                        existencia: movimiento.existenciaPosterior,
                        producto: movimiento.producto,
                        bodega: movimiento.bodega,
                        tipo: movimiento.tipoMovimiento,
                        cantidad: movimiento.cantidad,
                        motivo
                    }),
                    /*
                     * `Descripcion` es `varchar(300)` y CP1252: se recorta y se escribe `->`, **nunca**
                     * `→`, que se guarda como `?` (pasó en seis tiquetes).
                     */
                    descripcion: `${ACCION_AUTORIZACION_NEGATIVO}: ${movimiento.producto} en ${movimiento.bodega}, ${movimiento.existenciaAnterior} -> ${movimiento.existenciaPosterior}. Motivo: ${motivo}`.slice(0, 300)
                },
                manager
            );

            return movimiento;
        });
    }

    private async registrarConAuditoria(
        sentencia: string,
        parametros: unknown[],
        detalle: { productoId: number; bodegaId: number; motivo: string },
        accion: string,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<MovimientoRespuesta> {
        return this.dataSource.transaction(async (manager) => {
            try {
                await manager.query(sentencia, parametros);
            } catch (error) {
                /* `traducir` y no `ejecutar`: la sentencia tiene que ir por el `manager` de la transacción. */
                throw this.traducir(error);
            }

            /*
             * El movimiento recién escrito, **leído dentro de la transacción**: es de donde salen la
             * existencia anterior y la posterior que el criterio 4 pide en la bitácora.
             */
            const filas = (await manager.query('EXEC sp_MovimientosInventario_Listar @0, @1, @2, @3, @4, @5', [
                null,
                detalle.productoId,
                detalle.bodegaId,
                null,
                null,
                null
            ])) as FilaMovimiento[];

            const movimiento = this.deFilaMovimiento(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion,
                    /* `UPDATE`, no `INSERT` — mismo hallazgo y misma razón que en `autorizarNegativo`
                       de arriba: con `ValoresAnteriores` poblado, el `CHECK` exige `UPDATE`. */
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'MovimientosInventario',
                    registroAfectadoId: movimiento.id,
                    valoresAnteriores: JSON.stringify({ existencia: movimiento.existenciaAnterior }),
                    valoresNuevos: JSON.stringify({
                        existencia: movimiento.existenciaPosterior,
                        tipo: movimiento.tipoMovimiento,
                        cantidad: movimiento.cantidad,
                        motivo: detalle.motivo
                    }),
                    descripcion: `${accion}: ${movimiento.producto} en ${movimiento.bodega}, ${movimiento.existenciaAnterior} -> ${movimiento.existenciaPosterior}. Motivo: ${detalle.motivo}`
                },
                manager
            );

            return movimiento;
        });
    }

    /**
     * Traslado entre bodegas (#89, criterios 1 a 6).
     *
     * **Devuelve las dos filas del par**, no una: el traslado es una salida y una entrada ligadas por
     * `DocumentoReferencia`, y mostrar sólo una haría creer que el material desapareció.
     *
     * La bitácora es best-effort: los dos movimientos **son** el registro —con usuario, fecha y las
     * existencias de las dos bodegas— así que perder la fila de auditoría no deja el traslado sin
     * responsable (§7.4 de la guía). A diferencia del ajuste del #88, acá no hay nada que «tapar»: la
     * existencia total no cambia, y eso es justamente lo que el criterio 4 pide.
     */
    async registrarTraslado(datos: RegistrarTrasladoDto, usuarioId: number, direccionIp: string | null): Promise<MovimientoRespuesta[]> {
        /* Criterio 2 también acá: la API no debería llegar al procedimiento con esto. */
        if (datos.bodegaOrigenId === datos.bodegaDestinoId) {
            throw new BadRequestException(MENSAJE_MISMA_BODEGA);
        }

        const filas: FilaMovimiento[] = await this.ejecutar('EXEC sp_MovimientosInventario_Trasladar @0, @1, @2, @3, @4, @5', [
            datos.productoId,
            datos.bodegaOrigenId,
            datos.bodegaDestinoId,
            datos.cantidad,
            usuarioId,
            datos.observaciones?.trim() || null
        ]);

        const movimientos = filas.map((fila) => this.deFilaMovimiento(fila));

        /*
         * El par se reconoce por el documento, que es lo único que las dos filas comparten (§2.c). Se
         * toma el de la fila más reciente, que el procedimiento acaba de escribir.
         */
        const documento = movimientos[0]?.documentoReferencia ?? null;
        const par = documento ? movimientos.filter((movimiento) => movimiento.documentoReferencia === documento) : movimientos.slice(0, 2);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_TRASLADO,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'MovimientosInventario',
            registroAfectadoId: par[0]?.id ?? 0,
            valoresNuevos: JSON.stringify({
                documento,
                producto: par[0]?.producto,
                cantidad: datos.cantidad,
                /* Las dos bodegas con su antes y después: es lo que hace auditable el criterio 4. */
                movimientos: par.map((movimiento) => ({
                    bodega: movimiento.bodega,
                    anterior: movimiento.existenciaAnterior,
                    posterior: movimiento.existenciaPosterior
                }))
            }),
            descripcion: `Traslado ${documento ?? ''} de ${datos.cantidad} unidades de ${par[0]?.producto ?? ''}.`
        });

        return par;
    }

    /**
     * Las alertas de existencia mínima del usuario (#90, criterio 5).
     *
     * Sin esta lectura, la notificación que el criterio 5 genera existiría en una tabla que **ninguna
     * pantalla lee**. La bandeja completa de notificaciones es el #118/#119; acá va sólo lo de inventario.
     */
    /**
     * Los productos en o por debajo de su existencia mínima (#91, criterios 2, 5 y 6).
     *
     * **Un solo endpoint alimenta el indicador del panel y su detalle**: el conteo es el largo de esta
     * lista. Dos consultas para el mismo dato se desincronizan (§2.a del documento).
     *
     * La diferencia viene **calculada por el procedimiento**, no por el front: es lo que ordena la
     * lista, y calcularla en dos lados es tenerla mal en uno.
     */
    /**
     * El kardex de un producto (#92, criterios 1, 2 y 3).
     *
     * **No es `listarMovimientos` con un filtro más.** Ese es el registro de operaciones, descendente;
     * éste es la vida de un producto, **ascendente**, para que la existencia posterior se lea como un
     * saldo que avanza. Por eso `productoId` es obligatorio y la primera página es la más antigua.
     *
     * El procedimiento devuelve **una sola fila** con el total, el cuadre y los movimientos en JSON: el
     * driver entrega sólo el primer recordset (§5.5) y con un filtro sin resultados no habría ninguna
     * fila donde colgar el cuadre, que hay que advertir igual.
     */
    async consultarKardex(filtros: FiltrosDeKardex): Promise<KardexDeProducto> {
        const filas: {
            Total: number;
            Pagina: number;
            TamanioPagina: number;
            Cuadre: string;
            Movimientos: string;
        }[] = await this.ejecutar('EXEC sp_MovimientosInventario_ListarKardex @0, @1, @2, @3, @4, @5, @6, @7', [
            filtros.productoId,
            filtros.bodegaId ?? null,
            filtros.tipoMovimientoId ?? null,
            /* Los días viajan como los mandó la pantalla: el `AT TIME ZONE` del borde lo hace el SP. */
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.pagina ?? 1,
            filtros.tamanioPagina ?? 25,
            filtros.sinPaginar ? 1 : 0
        ]);

        const fila = filas[0];

        const cuadre: {
            BodegaID: number;
            Bodega: string;
            ExistenciaSegunKardex: number | string;
            ExistenciaActual: number | string;
            Diferencia: number | string;
            Cuadra: boolean;
        }[] = JSON.parse(fila.Cuadre);

        const movimientos: FilaMovimiento[] = JSON.parse(fila.Movimientos);

        return {
            total: Number(fila.Total),
            pagina: Number(fila.Pagina),
            tamanioPagina: Number(fila.TamanioPagina),
            cuadre: cuadre.map((entrada) => ({
                bodegaId: entrada.BodegaID,
                bodega: entrada.Bodega,
                /* Los tres los calcula el procedimiento y nunca son nulos: `Number` directo, no `numero`. */
                existenciaSegunKardex: Number(entrada.ExistenciaSegunKardex),
                existenciaActual: Number(entrada.ExistenciaActual),
                diferencia: Number(entrada.Diferencia),
                cuadra: Boolean(entrada.Cuadra)
            })),
            /*
             * `deFilaMovimiento` es el mismo mapeo del #87 —una sola forma del movimiento en toda la
             * API— y su `enIsoUtc` es justo lo que hace falta acá: dentro de `FOR JSON PATH` la fecha
             * viaja **sin zona** y `new Date` la leería como hora local, corriéndola seis horas (§11.3).
             */
            movimientos: movimientos.map((movimiento) => this.deFilaMovimiento(movimiento))
        };
    }

    async listarBajoMinimo(): Promise<ProductoBajoMinimo[]> {
        const filas: {
            ProductoID: number;
            CodigoInterno: string;
            Nombre: string;
            ExistenciaActual: number;
            ExistenciaMinima: number;
            Diferencia: number;
            ProveedorSugeridoID: number | null;
            ProveedorSugerido: string | null;
            ProveedorSugeridoPrecio: number | null;
        }[] = await this.ejecutar('EXEC sp_Productos_ListarBajoMinimo', []);

        return filas.map((fila) => ({
            productoId: fila.ProductoID,
            codigoInterno: fila.CodigoInterno,
            nombre: fila.Nombre,
            existenciaActual: Number(fila.ExistenciaActual),
            existenciaMinima: Number(fila.ExistenciaMinima),
            diferencia: Number(fila.Diferencia),
            /* §11.2: sin proveedor cargado las tres claves llegan `undefined`, y el contrato promete `null`. */
            proveedorSugeridoId: fila.ProveedorSugeridoID ?? null,
            proveedorSugerido: fila.ProveedorSugerido ?? null,
            proveedorSugeridoPrecio:
                fila.ProveedorSugeridoPrecio === null || fila.ProveedorSugeridoPrecio === undefined
                    ? null
                    : Number(fila.ProveedorSugeridoPrecio)
        }));
    }

    async listarAlertas(usuarioId: number, soloNoLeidas = false): Promise<AlertaDeInventario[]> {
        const filas: {
            NotificacionID: number;
            Tipo: string;
            Mensaje: string;
            TablaReferencia: string | null;
            RegistroReferenciaID: number | null;
            FechaGeneracion: Date | null;
            NotificacionLeida: boolean;
        }[] = await this.ejecutar('EXEC sp_Notificaciones_ListarInventario @0, @1', [usuarioId, soloNoLeidas ? 1 : 0]);

        return filas.map((fila) => ({
            id: fila.NotificacionID,
            tipo: fila.Tipo,
            mensaje: fila.Mensaje,
            tablaReferencia: fila.TablaReferencia ?? null,
            registroReferenciaId: fila.RegistroReferenciaID ?? null,
            /* §11.3 de la guía: toda fecha que sale de la base pasa por `enIsoUtc`. */
            fechaGeneracion: enIsoUtc(fila.FechaGeneracion),
            leida: Boolean(fila.NotificacionLeida)
        }));
    }

    /**
     * Marca una alerta como leída (#90, criterio 5).
     *
     * **Sólo las propias**: el procedimiento filtra por `UsuarioDestinoID`, así que nadie puede marcar la
     * notificación de otro. Sin esto, la alerta se queda en el buzón para siempre y a la tercera nadie la
     * mira.
     */
    async marcarAlertaLeida(notificacionId: number, usuarioId: number): Promise<AlertaDeInventario[]> {
        await this.ejecutar('EXEC sp_Notificaciones_MarcarLeida @0, @1', [notificacionId, usuarioId]);

        return this.listarAlertas(usuarioId);
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `515xx`. */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 51501) {
            return new BadRequestException(message ?? MENSAJE_NOMBRE_REQUERIDO);
        }

        /* **409**: el nombre puede estar bien escrito; lo que pasa es que ya existe (§4.3 de la guía). */
        if (numero === 51502) {
            return new ConflictException(message ?? MENSAJE_NOMBRE_REPETIDO);
        }

        if (numero === 51503) {
            return new NotFoundException(message ?? MENSAJE_BODEGA_INEXISTENTE);
        }

        /*
         * Criterio 3. **409**: el cuerpo está bien —`activo: false` es válido—; lo que no admite la
         * operación es el estado del inventario en esa bodega.
         */
        if (numero === 51504) {
            return new ConflictException(message ?? MENSAJE_BODEGA_CON_EXISTENCIAS);
        }

        /* #87: cantidad, producto, bodega o tipo inválidos. **400**: hay que corregir el dato. */
        if (numero === 51511) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_INVALIDA);
        }

        if (numero === 51512) {
            return new BadRequestException(message ?? MENSAJE_PRODUCTO_INVALIDO);
        }

        if (numero === 51513) {
            return new NotFoundException(message ?? MENSAJE_BODEGA_INEXISTENTE);
        }

        if (numero === 51514) {
            return new BadRequestException(message ?? MENSAJE_TIPO_INVALIDO);
        }

        /*
         * §2.d: el traslado toca dos bodegas y son dos movimientos. **400 y no 409**: el tipo elegido no
         * corresponde a esta operación, y el mensaje dice cuál usar.
         */
        if (numero === 51515) {
            return new BadRequestException(message ?? MENSAJE_USE_TRASLADO);
        }

        /*
         * Criterio 4 del #87. **409**: el cuerpo está bien; lo que no admite la operación es la
         * existencia. Y con `inventario/autorizar-negativo` la misma petición pasa, así que no es una
         * negativa definitiva.
         */
        /*
         * El 51516 lo lanza el procedimiento general con **el literal que le mandó el llamador** (§2.d
         * del #88): el ajuste dice «El ajuste supera la existencia disponible.» y el movimiento general
         * «La operación dejaría la existencia en negativo.». Por eso el `message` va primero.
         */
        if (numero === 51516) {
            return new ConflictException(message ?? MENSAJE_EXISTENCIA_NEGATIVA);
        }

        /* #88: el motivo, la cantidad en cero y el catálogo sin sembrar. */
        if (numero === 51521) {
            return new BadRequestException(message ?? MENSAJE_MOTIVO_REQUERIDO);
        }

        if (numero === 51522) {
            return new BadRequestException(message ?? MENSAJE_AJUSTE_CERO);
        }

        /* #89: los cinco rechazos del traslado. */
        /* #90: la notificación ajena o inexistente. */
        if (numero === 51541) {
            return new NotFoundException(message ?? MENSAJE_NOTIFICACION_INEXISTENTE);
        }

        if (numero === 51531) {
            return new BadRequestException(message ?? MENSAJE_MISMA_BODEGA);
        }

        if (numero === 51532) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_TRASLADO_INVALIDA);
        }

        if (numero === 51533) {
            return new BadRequestException(message ?? MENSAJE_PRODUCTO_INVALIDO);
        }

        if (numero === 51534) {
            return new NotFoundException(message ?? MENSAJE_BODEGA_INACTIVA);
        }

        if (numero === 51535) {
            return new ConflictException(message ?? MENSAJE_FALTA_TIPO_AJUSTE);
        }

        /*
         * Criterio 3 del #89. **409**: el cuerpo está bien; lo que no alcanza es la existencia de esa
         * bodega. Y acá **no hay permiso que lo levante**: si el material no estaba, no se movió.
         */
        if (numero === 51536) {
            return new ConflictException(message ?? MENSAJE_ORIGEN_SIN_EXISTENCIA);
        }

        /*
         * #93. **400 y no 409**: falta un dato del cuerpo y hay que escribirlo (§4.3). No es que el
         * sistema no admita la operación ahora — la admite en cuanto venga el motivo.
         */
        if (numero === 51517) {
            return new BadRequestException(message ?? MENSAJE_MOTIVO_AUTORIZACION_REQUERIDO);
        }

        /* #92: el kardex de un producto que no existe. **404**, no 400: el dato tiene forma válida. */
        if (numero === 51592) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        if (numero === 51523) {
            return new ConflictException(message ?? MENSAJE_FALTA_TIPO_AJUSTE);
        }

        return error;
    }
}
