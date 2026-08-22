import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgregarLineaDto, CrearCompraDto } from './dto/compra.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_CONFIRMACION,
    MENSAJE_FALTA_TIPO_COMPRA,
    MENSAJE_SIN_BODEGA,
    MENSAJE_SIN_LINEAS_QUE_CONFIRMAR,
    MENSAJE_YA_CONFIRMADA,
    ACCION_LINEA_AGREGADA,
    MENSAJE_ABONO_INVALIDO,
    MENSAJE_ABONO_SUPERA_TOTAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CANTIDAD_O_COSTO_INVALIDO,
    MENSAJE_COMPRA_INEXISTENTE,
    MENSAJE_FALTA_ESTADO,
    MENSAJE_FORMA_PAGO_REQUERIDA,
    MENSAJE_MODALIDAD_INVALIDA,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MENSAJE_SOLO_PENDIENTE,
    MODULO_BITACORA
} from './mensajes';

/**
 * Normaliza una fecha del cuerpo a UTC antes del procedimiento.
 *
 * **SQL Server descarta el desplazamiento en vez de aplicarlo** al convertir a `datetime2` (§11.3), así
 * que `2026-08-22T00:00:00-06:00` se guardaría como las 00:00 y no como las 06:00 UTC.
 *
 * Vive acá y no en `common/fechas.ts` porque ahí sólo está `enIsoUtc`; el módulo de órdenes tiene su
 * propia copia de este helper. Unificarlos es una limpieza que no le corresponde a este tiquete.
 */
const aUtc = (valor: string): string => new Date(valor).toISOString();

/** Una línea de la compra (#97, criterio 1). */
export interface LineaDeCompra {
    id: number;
    productoId: number;
    producto: string;
    codigoInterno: string;
    cantidad: number;
    /** Congelado al registrar: no sigue al precio del proveedor (§2.c). */
    costoUnitario: number;
    importe: number;
}

/** Un pago de la compra. **Acá vive la forma de pago**, no en la cabecera (§2.a). */
export interface PagoDeCompra {
    id: number;
    monto: number;
    formaPagoId: number;
    formaPago: string | null;
    numeroReferencia: string | null;
    fechaHora: string | null;
    observaciones: string | null;
}

export interface CompraRespuesta {
    id: number;
    codigo: string;
    proveedorId: number;
    proveedor: string;
    numFacturaProveedor: string | null;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number | null;
    estado: string | null;
    usuarioId: number;
    usuario: string | null;
    /** **Derivada del saldo**, no almacenada (§2.b). */
    modalidad: 'contado' | 'credito' | 'parcial';
    totalPagado: number;
    lineas: LineaDeCompra[];
    pagos: PagoDeCompra[];
}

export interface EstadoDeCompra {
    estadoCompraId: number;
    nombre: string;
}

export interface FormaDePago {
    formaPagoId: number;
    nombre: string;
}

interface FilaCompra {
    CompraID: number;
    CodigoCompra: string;
    ProveedorID: number;
    Proveedor: string;
    NumFacturaProveedor: string | null;
    Fecha: Date | string | null;
    Subtotal: number | string;
    Impuestos: number | string;
    Descuentos: number | string;
    Total: number | string;
    SaldoPendiente: number | string;
    EstadoCompraID: number | null;
    Estado: string | null;
    UsuarioID: number;
    Usuario: string | null;
    Modalidad: 'contado' | 'credito' | 'parcial';
    TotalPagado: number | string;
    Lineas: string;
    Pagos: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Compras (#97, y base del #98 al #100).
 *
 * **Este módulo no toca el inventario.** La compra nace pendiente de confirmación y las existencias se
 * mueven en el #98, por `sp_MovimientosInventario_Insertar`, que sigue siendo el único escritor de
 * `ExistenciasProductos`.
 */
@Injectable()
export class ComprasService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    /** Del servidor, nunca de una constante del front (§11.5). */
    async listarEstados(): Promise<EstadoDeCompra[]> {
        const filas: { EstadoCompraID: number; Nombre: string }[] = await this.ejecutar('EXEC sp_Compras_ListarEstados', []);

        return filas.map((fila) => ({ estadoCompraId: fila.EstadoCompraID, nombre: fila.Nombre }));
    }

    /** Catálogo **compartido** con ventas (#101) y pagos (#111). */
    async listarFormasDePago(): Promise<FormaDePago[]> {
        const filas: { FormaPagoID: number; Nombre: string }[] = await this.ejecutar('EXEC sp_FormasPago_Listar', []);

        return filas.map((fila) => ({ formaPagoId: fila.FormaPagoID, nombre: fila.Nombre }));
    }

    async listar(): Promise<CompraRespuesta[]> {
        const filas: FilaCompra[] = await this.ejecutar('EXEC sp_Compras_Listar @0', [null]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<CompraRespuesta> {
        const filas: FilaCompra[] = await this.ejecutar('EXEC sp_Compras_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_COMPRA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Registra la compra (#97, criterios 1 al 6).
     *
     * **Las líneas viajan como un JSON en un parámetro, no en N llamadas** (§5.4): si la API insertara
     * una por una, un fallo en la tercera dejaría las dos primeras guardadas. El procedimiento abre su
     * transacción y hace `ROLLBACK` completo.
     */
    async crear(datos: CrearCompraDto, usuarioId: number, direccionIp: string | null): Promise<CompraRespuesta> {
        const filas: FilaCompra[] = await this.ejecutar('EXEC sp_Compras_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10', [
            datos.proveedorId,
            usuarioId,
            JSON.stringify(datos.lineas),
            datos.numFacturaProveedor?.trim() || null,
            /* `aUtc` **antes** del procedimiento: SQL Server descarta el desplazamiento (§11.3). */
            datos.fecha ? aUtc(datos.fecha) : null,
            datos.impuestos ?? 0,
            datos.descuentos ?? 0,
            datos.modalidad ?? 'credito',
            datos.montoAbonado ?? null,
            datos.formaPagoId ?? null,
            datos.numeroReferencia?.trim() || null
        ]);

        const compra = this.deFila(filas[0]);

        /*
         * **Best-effort** (§7.4): la compra deja su propia fila con proveedor, fecha, totales y usuario.
         * Perder el registro de la bitácora no deja el hecho huérfano.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Compras',
            registroAfectadoId: compra.id,
            valoresNuevos: JSON.stringify({
                codigo: compra.codigo,
                proveedor: compra.proveedor,
                total: compra.total,
                saldo: compra.saldoPendiente,
                modalidad: compra.modalidad
            }),
            /* `Descripcion` es `varchar(300)` y CP1252: se recorta y se escribe `->`, nunca la flecha. */
            descripcion: `${ACCION_ALTA} ${compra.codigo}: ${compra.proveedor}, total ${compra.total}, saldo ${compra.saldoPendiente} (${compra.modalidad}).`.slice(0, 300)
        });

        return compra;
    }

    /** Criterio 6 — sólo sobre una compra **pendiente de confirmación**. */
    async agregarLinea(id: number, datos: AgregarLineaDto, usuarioId: number, direccionIp: string | null): Promise<CompraRespuesta> {
        const filas: FilaCompra[] = await this.ejecutar('EXEC sp_DetallesCompras_Insertar @0, @1, @2, @3', [
            id,
            datos.productoId,
            datos.cantidad,
            datos.costoUnitario
        ]);

        const compra = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_LINEA_AGREGADA,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'DetallesCompras',
            registroAfectadoId: compra.id,
            valoresNuevos: JSON.stringify({ productoId: datos.productoId, cantidad: datos.cantidad, costoUnitario: datos.costoUnitario }),
            descripcion: `${ACCION_LINEA_AGREGADA} ${compra.codigo}: producto ${datos.productoId}, nuevo total ${compra.total}.`.slice(0, 300)
        });

        return compra;
    }

    /**
     * Confirma la compra y **actualiza el inventario** (#98, criterios 1 al 6).
     *
     * El servicio no mueve nada: el procedimiento abre la transacción y **delega** cada línea en
     * `sp_MovimientosInventario_Insertar`, que sigue siendo el único escritor de `ExistenciasProductos`.
     *
     * La bitácora es **best-effort** (T4): el movimiento de inventario ya guarda quién, cuándo, cuánto y
     * las dos existencias, así que perder este registro no deja el hecho huérfano.
     */
    async confirmar(id: number, usuarioId: number, direccionIp: string | null, bodegaId?: number): Promise<CompraRespuesta> {
        const filas: FilaCompra[] = await this.ejecutar('EXEC sp_Compras_Confirmar @0, @1, @2', [id, usuarioId, bodegaId ?? null]);

        const compra = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CONFIRMACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Compras',
            registroAfectadoId: compra.id,
            valoresAnteriores: JSON.stringify({ estado: 'Pendiente de confirmación' }),
            valoresNuevos: JSON.stringify({ estado: compra.estado, lineas: compra.lineas.length }),
            descripcion: `${ACCION_CONFIRMACION} ${compra.codigo}: ${compra.lineas.length} producto(s) ingresados al inventario.`.slice(0, 300)
        });

        return compra;
    }

    private deFila(fila: FilaCompra): CompraRespuesta {
        const lineas: {
            DetalleCompraID: number;
            ProductoID: number;
            Producto: string;
            CodigoInterno: string;
            Cantidad: number | string;
            CostoUnitario: number | string;
            Importe: number | string;
        }[] = JSON.parse(fila.Lineas);

        const pagos: {
            PagoCompraID: number;
            Monto: number | string;
            FormaPagoID: number;
            FormaPago: string | null;
            NumeroReferencia: string | null;
            FechaHora: string | null;
            Observaciones: string | null;
        }[] = JSON.parse(fila.Pagos);

        return {
            id: fila.CompraID,
            codigo: fila.CodigoCompra,
            proveedorId: fila.ProveedorID,
            proveedor: fila.Proveedor,
            /* §11.2: las claves nulas no vienen en el JSON y el contrato promete `null`. */
            numFacturaProveedor: fila.NumFacturaProveedor ?? null,
            fecha: enIsoUtc(fila.Fecha),
            subtotal: Number(fila.Subtotal),
            impuestos: Number(fila.Impuestos),
            descuentos: Number(fila.Descuentos),
            total: Number(fila.Total),
            saldoPendiente: Number(fila.SaldoPendiente),
            estadoId: fila.EstadoCompraID ?? null,
            estado: fila.Estado ?? null,
            usuarioId: fila.UsuarioID,
            usuario: fila.Usuario ?? null,
            modalidad: fila.Modalidad,
            totalPagado: Number(fila.TotalPagado),
            lineas: lineas.map((linea) => ({
                id: linea.DetalleCompraID,
                productoId: linea.ProductoID,
                producto: linea.Producto,
                codigoInterno: linea.CodigoInterno,
                cantidad: Number(linea.Cantidad),
                costoUnitario: Number(linea.CostoUnitario),
                importe: Number(linea.Importe)
            })),
            pagos: pagos.map((pago) => ({
                id: pago.PagoCompraID,
                monto: Number(pago.Monto),
                formaPagoId: pago.FormaPagoID,
                formaPago: pago.FormaPago ?? null,
                numeroReferencia: pago.NumeroReferencia ?? null,
                /* Dentro de `FOR JSON PATH` la fecha viaja **sin zona**: `enIsoUtc` le pone la `Z`. */
                fechaHora: enIsoUtc(pago.FechaHora),
                observaciones: pago.Observaciones ?? null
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

    /** Los `517xx` del módulo (§4.3 de la guía). */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /* **400**: falta un dato y hay que escribirlo. */
        if (numero === 51701) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (numero === 51702) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_O_COSTO_INVALIDO);
        }

        if (numero === 51703) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        if (numero === 51704) {
            return new BadRequestException(message ?? MENSAJE_ABONO_INVALIDO);
        }

        /*
         * **409**: el monto está bien formado; lo que no admite la operación es que supere el total.
         * «Arreglá el dato» es 400; «no en este caso» es 409 (§4.3).
         */
        if (numero === 51705) {
            return new ConflictException(message ?? MENSAJE_ABONO_SUPERA_TOTAL);
        }

        if (numero === 51706) {
            return new BadRequestException(message ?? MENSAJE_MODALIDAD_INVALIDA);
        }

        if (numero === 51707) {
            return new BadRequestException(message ?? MENSAJE_FORMA_PAGO_REQUERIDA);
        }

        /* **500**: no es culpa de quien pide; es el catálogo sin sembrar. */
        if (numero === 51708) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_ESTADO);
        }

        if (numero === 51709) {
            return new NotFoundException(message ?? MENSAJE_COMPRA_INEXISTENTE);
        }

        /* **409**: la línea está bien; lo que no admite la operación es el estado de la compra. */
        if (numero === 51710) {
            return new ConflictException(message ?? MENSAJE_SOLO_PENDIENTE);
        }

        if (numero === 51721) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_TIPO_COMPRA);
        }

        if (numero === 51722) {
            return new ConflictException(message ?? MENSAJE_SIN_LINEAS_QUE_CONFIRMAR);
        }

        /* **409**: la compra está bien; lo que falta es una bodega donde meter la mercadería. */
        if (numero === 51723) {
            return new ConflictException(message ?? MENSAJE_SIN_BODEGA);
        }

        /*
         * Criterio 3 del #98. **409**: la petición es válida, pero el estado del sistema no admite la
         * operación ahora — «no en este momento» es 409 (§4.3).
         */
        if (numero === 51724) {
            return new ConflictException(message ?? MENSAJE_YA_CONFIRMADA);
        }

        return error;
    }
}
