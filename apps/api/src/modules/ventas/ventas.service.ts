import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgregarLineaVentaDto, CrearVentaDto } from './dto/venta.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_LINEA_AGREGADA,
    MENSAJE_CANTIDAD_O_PRECIO_INVALIDO,
    MENSAJE_CLIENTE_INEXISTENTE,
    MENSAJE_DESCUENTO_SOBRE_LIMITE,
    MENSAJE_DESCUENTO_SUPERA_LINEA,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_FALTA_ESTADO,
    MENSAJE_FORMA_PAGO_REQUERIDA,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MENSAJE_SIN_BODEGA,
    MENSAJE_SIN_PRODUCTOS,
    MENSAJE_VENDEDOR_REQUERIDO,
    MENSAJE_VENTA_ANULADA,
    MENSAJE_VENTA_INEXISTENTE,
    MODULO_BITACORA,
    PERMISO_APLICAR_DESCUENTO,
    PERMISO_AUTORIZAR_NEGATIVO
} from './mensajes';

/**
 * Normaliza una fecha del cuerpo a UTC antes del procedimiento.
 *
 * SQL Server **descarta el desplazamiento** en vez de aplicarlo al convertir a `datetime2` (§11.3).
 */
const aUtc = (valor: string): string => new Date(valor).toISOString();

export interface LineaDeVenta {
    id: number;
    productoId: number;
    producto: string;
    codigoInterno: string;
    cantidad: number;
    /** Conservado al registrar: no sigue al precio del catálogo. */
    precioUnitario: number;
    descuentos: number;
    /** Con el descuento de la línea ya aplicado: es lo que se cobró. */
    importe: number;
}

export interface VentaRespuesta {
    id: number;
    codigo: string;
    clienteId: number;
    cliente: string;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    empleadoVendedorId: number;
    vendedor: string | null;
    empleadoCajeroId: number | null;
    cajero: string | null;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    formaPagoId: number;
    formaPago: string | null;
    estadoId: number;
    estado: string | null;
    lineas: LineaDeVenta[];
}

export interface EstadoDeVenta {
    estadoVentaId: number;
    nombre: string;
}

/** Lo que la pantalla necesita del servidor para avisar **antes** de mandar (§2.d y §11.5). */
export interface ConfiguracionDeVentas {
    limiteDescuentos: number;
    porcentajeImpuestoDefault: number;
    moneda: string;
    /** El cliente genérico, para preseleccionarlo sin adivinar su id. */
    clienteContadoId: number | null;
}

interface FilaVenta {
    VentaID: number;
    CodigoVenta: string;
    ClienteID: number;
    Cliente: string;
    OrdenTrabajoID: number | null;
    OrdenTrabajo: string | null;
    EmpleadoVendedorID: number;
    Vendedor: string | null;
    EmpleadoCajeroID: number | null;
    Cajero: string | null;
    FechaHora: Date | string | null;
    Subtotal: number | string;
    Impuestos: number | string;
    Descuentos: number | string;
    Total: number | string;
    FormaPagoID: number;
    FormaPago: string | null;
    EstadoVentaID: number;
    Estado: string | null;
    Lineas: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Ventas (#101, y base del #102 al #105).
 *
 * **Este módulo no escribe `ExistenciasProductos`.** Es el tercero que mueve inventario —después del
 * consumo del #70 y la compra del #98— y el único escritor sigue siendo
 * `sp_MovimientosInventario_Insertar`.
 */
@Injectable()
export class VentasService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    async listarEstados(): Promise<EstadoDeVenta[]> {
        const filas: { EstadoVentaID: number; Nombre: string }[] = await this.ejecutar('EXEC sp_Ventas_ListarEstados', []);

        return filas.map((fila) => ({ estadoVentaId: fila.EstadoVentaID, nombre: fila.Nombre }));
    }

    async obtenerConfiguracion(): Promise<ConfiguracionDeVentas> {
        const filas: {
            LimiteDescuentos: number | string;
            PorcentajeImpuestoDefault: number | string;
            Moneda: string;
            ClienteContadoID: number | null;
        }[] = await this.ejecutar('EXEC sp_Ventas_ObtenerConfiguracion', []);

        const fila = filas[0];

        return {
            limiteDescuentos: Number(fila?.LimiteDescuentos ?? 0),
            porcentajeImpuestoDefault: Number(fila?.PorcentajeImpuestoDefault ?? 0),
            moneda: fila?.Moneda ?? 'CRC',
            clienteContadoId: fila?.ClienteContadoID ?? null
        };
    }

    async listar(): Promise<VentaRespuesta[]> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_Ventas_Listar @0', [null]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<VentaRespuesta> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_Ventas_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_VENTA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Registra la venta (#101, criterios 1 al 6).
     *
     * **Las dos autorizaciones salen de los permisos de la sesión**, nunca del cuerpo:
     * `inventario/autorizar-negativo` para vender sin existencia (#93) y `ventas/aplicar-descuento`
     * para pasar el límite de `ConfiguracionesGenerales`. Si viajaran en la petición, cualquiera se
     * autorizaría solo.
     */
    async crear(datos: CrearVentaDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<VentaRespuesta> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_Ventas_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12', [
            datos.empleadoVendedorId,
            datos.formaPagoId,
            actual.usuarioId,
            JSON.stringify(datos.lineas),
            datos.clienteId ?? null,
            datos.ordenTrabajoId ?? null,
            datos.empleadoCajeroId ?? null,
            /* `aUtc` **antes** del procedimiento: SQL Server descarta el desplazamiento (§11.3). */
            datos.fechaHora ? aUtc(datos.fechaHora) : null,
            datos.impuestos ?? null,
            datos.bodegaId ?? null,
            actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0,
            datos.motivoAutorizacion?.trim() || null,
            actual.permisos.includes(PERMISO_APLICAR_DESCUENTO) ? 1 : 0
        ]);

        const venta = this.deFila(filas[0]);

        /*
         * **Best-effort** (§7.4): la venta deja su propia fila con cliente, vendedor, fecha y totales,
         * y el movimiento de inventario guarda su parte. Perder este registro no deja el hecho huérfano.
         */
        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Ventas',
            registroAfectadoId: venta.id,
            valoresNuevos: JSON.stringify({ codigo: venta.codigo, cliente: venta.cliente, total: venta.total, lineas: venta.lineas.length }),
            /* `varchar(300)` y CP1252: se recorta y se escribe `->`, nunca la flecha (§11.7). */
            descripcion: `${ACCION_ALTA} ${venta.codigo}: ${venta.cliente}, total ${venta.total}.`.slice(0, 300)
        });

        return venta;
    }

    /** Criterio 6 — agrega una línea a una venta confirmada y **descuenta su inventario**. */
    async agregarLinea(id: number, datos: AgregarLineaVentaDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<VentaRespuesta> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_DetallesVentas_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8', [
            id,
            datos.productoId,
            datos.cantidad,
            datos.precioUnitario,
            actual.usuarioId,
            datos.descuentos ?? 0,
            datos.bodegaId ?? null,
            actual.permisos.includes(PERMISO_AUTORIZAR_NEGATIVO) ? 1 : 0,
            datos.motivoAutorizacion?.trim() || null
        ]);

        const venta = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_LINEA_AGREGADA,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'DetallesVentas',
            registroAfectadoId: venta.id,
            valoresNuevos: JSON.stringify({ productoId: datos.productoId, cantidad: datos.cantidad }),
            descripcion: `${ACCION_LINEA_AGREGADA} ${venta.codigo}: producto ${datos.productoId}, nuevo total ${venta.total}.`.slice(0, 300)
        });

        return venta;
    }

    private deFila(fila: FilaVenta): VentaRespuesta {
        const lineas: {
            DetalleVentaID: number;
            ProductoID: number;
            Producto: string;
            CodigoInterno: string;
            Cantidad: number | string;
            PrecioUnitario: number | string;
            Descuentos: number | string;
            Importe: number | string;
        }[] = JSON.parse(fila.Lineas);

        return {
            id: fila.VentaID,
            codigo: fila.CodigoVenta,
            clienteId: fila.ClienteID,
            cliente: fila.Cliente,
            /* §11.2: las claves nulas no vienen en el JSON y el contrato promete `null`. */
            ordenTrabajoId: fila.OrdenTrabajoID ?? null,
            ordenTrabajo: fila.OrdenTrabajo ?? null,
            empleadoVendedorId: fila.EmpleadoVendedorID,
            vendedor: fila.Vendedor ?? null,
            empleadoCajeroId: fila.EmpleadoCajeroID ?? null,
            cajero: fila.Cajero ?? null,
            fechaHora: enIsoUtc(fila.FechaHora),
            subtotal: Number(fila.Subtotal),
            impuestos: Number(fila.Impuestos),
            descuentos: Number(fila.Descuentos),
            total: Number(fila.Total),
            formaPagoId: fila.FormaPagoID,
            formaPago: fila.FormaPago ?? null,
            estadoId: fila.EstadoVentaID,
            estado: fila.Estado ?? null,
            lineas: lineas.map((linea) => ({
                id: linea.DetalleVentaID,
                productoId: linea.ProductoID,
                producto: linea.Producto,
                codigoInterno: linea.CodigoInterno,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
                descuentos: Number(linea.Descuentos),
                importe: Number(linea.Importe)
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

    /** Los `518xx` del módulo, más el `51516` que llega de inventario (§4.3 de la guía). */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /*
         * Criterio 3 — llega del inventario con **el literal que este módulo le mandó**. **409**: el
         * cuerpo está bien; lo que no admite la operación es la existencia. Y con
         * `inventario/autorizar-negativo` la misma petición pasa, así que no es definitiva.
         */
        if (numero === 51516) {
            return new ConflictException(message ?? MENSAJE_EXISTENCIA_INSUFICIENTE);
        }

        /* #93: autorizado pero sin motivo. **400**: falta un dato del cuerpo. */
        if (numero === 51517) {
            return new BadRequestException(message ?? 'Debe indicar el motivo de la autorización de existencia negativa.');
        }

        if (numero === 51801) {
            return new NotFoundException(message ?? MENSAJE_CLIENTE_INEXISTENTE);
        }

        if (numero === 51802) {
            return new BadRequestException(message ?? MENSAJE_VENDEDOR_REQUERIDO);
        }

        if (numero === 51803) {
            return new BadRequestException(message ?? MENSAJE_FORMA_PAGO_REQUERIDA);
        }

        if (numero === 51804) {
            return new BadRequestException(message ?? MENSAJE_SIN_PRODUCTOS);
        }

        if (numero === 51805) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_O_PRECIO_INVALIDO);
        }

        if (numero === 51806) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        /* **409**: el producto está bien; lo que falta es una bodega de donde sacarlo. */
        if (numero === 51807) {
            return new ConflictException(message ?? MENSAJE_SIN_BODEGA);
        }

        if (numero === 51808) {
            return new BadRequestException(message ?? MENSAJE_DESCUENTO_SUPERA_LINEA);
        }

        /*
         * §2.d — **409**: el descuento está bien formado; lo que no admite la operación es que supere
         * el límite **sin la clave**. Con `ventas/aplicar-descuento` la misma petición pasa.
         */
        if (numero === 51809) {
            return new ConflictException(message ?? MENSAJE_DESCUENTO_SOBRE_LIMITE);
        }

        /* **500**: no es culpa de quien pide; es el catálogo sin sembrar. */
        if (numero === 51810) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_ESTADO);
        }

        if (numero === 51811) {
            return new NotFoundException(message ?? MENSAJE_VENTA_INEXISTENTE);
        }

        if (numero === 51812) {
            return new ConflictException(message ?? MENSAJE_VENTA_ANULADA);
        }

        return error;
    }
}
