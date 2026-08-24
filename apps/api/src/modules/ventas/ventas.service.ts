import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgregarLineaVentaDto, CrearVentaDto } from './dto/venta.dto';
import { RegistrarDevolucionDto } from './dto/devolucion.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_ANULACION_VENTA,
    ACCION_DESCUENTO_AUTORIZADO,
    MENSAJE_FACTURA_YA_PAGADA,
    MENSAJE_MOTIVO_ANULACION_VENTA,
    MENSAJE_VENTA_CON_DEVOLUCIONES,
    MENSAJE_VENTA_YA_ANULADA,
    ACCION_DEVOLUCION,
    MENSAJE_CANTIDAD_DEVUELTA_INVALIDA,
    MENSAJE_CANTIDAD_SUPERA_VENDIDA,
    MENSAJE_FACTURA_PAGADA,
    MENSAJE_FALTA_TIPO_DEVOLUCION,
    MENSAJE_LINEA_INEXISTENTE,
    MENSAJE_LINEA_YA_DEVUELTA,
    MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO,
    MENSAJE_SIN_BODEGA_DEVOLUCION,
    MENSAJE_VENTA_ANULADA_DEVOLUCION,
    ACCION_COMPROBANTE,
    MENSAJE_SOLO_VENTA_CONFIRMADA,
    MENSAJE_YA_TIENE_COMPROBANTE,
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
    /** #105, criterio 4 — la marca con la que la pantalla diferencia la venta anulada. */
    estaAnulada: boolean;
    lineas: LineaDeVenta[];
}

export interface FiltrosDeVentas {
    clienteId?: number;
    vendedorId?: number;
    estadoVentaId?: number;
    /** Días del taller: el borde a UTC lo traduce el procedimiento. */
    desde?: string;
    hasta?: string;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeVentas {
    total: number;
    pagina: number;
    tamanioPagina: number;
    ventas: VentaRespuesta[];
}

/** La factura que el #102 genera desde la venta. La escribe **el escritor único** del #106. */
export interface FacturaDeVenta {
    id: number;
    codigo: string;
    clienteId: number;
    cliente: string;
    ventaId: number | null;
    venta: string | null;
    ordenTrabajoId: number | null;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number;
    estado: string | null;
    productos: { id: number; productoId: number; producto: string; codigoInterno: string; cantidad: number; precioUnitario: number; importe: number }[];
    servicios: { id: number; servicioId: number; servicio: string; cantidad: number; precioUnitario: number; importe: number }[];
}

interface FilaFactura {
    FacturaID: number;
    CodigoFactura: string;
    ClienteID: number;
    Cliente: string;
    VentaID: number | null;
    Venta: string | null;
    OrdenTrabajoID: number | null;
    FechaHora: Date | string | null;
    Subtotal: number | string;
    Impuestos: number | string;
    Descuentos: number | string;
    Total: number | string;
    SaldoPendiente: number | string;
    EstadoFacturaID: number;
    Estado: string | null;
    Productos: string;
    Servicios: string;
}

/** Una devolución registrada (#103). **Sin cantidad propia**: la tabla no la tiene. */
export interface DevolucionDeVenta {
    id: number;
    detalleVentaId: number;
    productoId: number;
    producto: string;
    /** La cantidad **de la línea de venta**, porque se devuelve completa. */
    cantidad: number;
    precioUnitario: number;
    motivo: string | null;
    fecha: string | null;
    usuarioId: number;
    usuario: string | null;
}

interface FilaDevolucion {
    DevolucionVentaID: number;
    DetalleVentaID: number;
    ProductoID: number;
    Producto: string;
    Cantidad: number | string;
    PrecioUnitario: number | string;
    Motivo: string | null;
    Fecha: Date | string | null;
    UsuarioID: number;
    Usuario: string | null;
}

/** El motivo de la anulación, **leído de la bitácora**: `Ventas` no tiene la columna (#104 §2.b). */
export interface MotivoDeAnulacion {
    bitacoraId: number;
    usuarioId: number;
    usuario: string | null;
    fechaHora: string | null;
    descripcion: string | null;
    motivo: string | null;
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
    EstaAnulada?: boolean;
    TotalRegistros?: number;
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

    /**
     * La lista con sus filtros, **paginada en SQL** (#105, criterios 1, 2 y 4).
     *
     * La lista de ventas es la tabla que más rápido crece del sistema: traerla entera para que el
     * `DataTable` la recorte es justo lo que §2.b pide no hacer.
     */
    async listar(filtros: FiltrosDeVentas = {}): Promise<PaginaDeVentas> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_Ventas_Listar @0, @1, @2, @3, @4, @5, @6, @7', [
            null,
            filtros.clienteId ?? null,
            filtros.vendedorId ?? null,
            filtros.estadoVentaId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.pagina ?? 1,
            filtros.tamanioPagina ?? 25
        ]);

        return {
            total: Number(filas[0]?.TotalRegistros ?? 0),
            pagina: filtros.pagina ?? 1,
            tamanioPagina: filtros.tamanioPagina ?? 25,
            ventas: filas.map((fila) => this.deFila(fila))
        };
    }

    /** Criterio 3 — **delega en `_Listar`**: dos consultas iguales se desincronizan. */
    async obtener(id: number): Promise<VentaRespuesta> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_Ventas_Obtener @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_VENTA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * TRV-02 (#134): mismo criterio que `CotizacionesService.auditarDescuentoSiHaceFalta` —
     * `sp_Ventas_Insertar` ya rechaza el descuento sin autorización (51809, criterio 2); esto
     * es el rastro del criterio 3. El porcentaje se recalcula sólo para el texto de la
     * auditoría, nunca para decidir nada: esa decisión ya la tomó el procedimiento.
     */
    private async auditarDescuentoSiHaceFalta(venta: VentaRespuesta, limiteDescuentos: number, motivo: string | undefined, actual: { usuarioId: number }, direccionIp: string | null): Promise<void> {
        const base = venta.subtotal ?? 0;
        const descuentos = venta.descuentos ?? 0;
        const porcentaje = base > 0 ? (descuentos * 100) / base : 0;

        if (descuentos <= 0 || porcentaje <= limiteDescuentos) {
            return;
        }

        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_DESCUENTO_AUTORIZADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Ventas',
            registroAfectadoId: venta.id,
            valoresAnteriores: JSON.stringify({ limiteDescuentos }),
            valoresNuevos: JSON.stringify({ descuentos, porcentajeAplicado: Number(porcentaje.toFixed(2)) }),
            descripcion: `Venta ${venta.codigo}: descuento de ${porcentaje.toFixed(2)}% autorizado sobre el límite de ${limiteDescuentos}%. Motivo: ${motivo?.trim() || 'sin indicar'}.`
        });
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

        const { limiteDescuentos } = await this.obtenerConfiguracion();
        await this.auditarDescuentoSiHaceFalta(venta, limiteDescuentos, datos.motivoAutorizacionDescuento, actual, direccionIp);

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

    /**
     * Genera el comprobante de la venta (#102).
     *
     * **No inserta en `Facturas`**: el procedimiento delega en `sp_Facturas_Insertar`, que es el único
     * escritor de esa tabla y lo comparte con el #106.
     *
     * El criterio 3 se comprueba **dos veces y a propósito**: acá, para poder devolver un 409 con el id
     * y el código de la factura existente —sin eso la pantalla no puede «ofrecer abrirlo»—, y dentro
     * del procedimiento con `UPDLOCK`, que es la que de verdad impide la carrera.
     */
    async generarComprobante(ventaId: number, usuarioId: number, direccionIp: string | null): Promise<FacturaDeVenta> {
        /*
         * El pre-chequeo existe **para dar un 409 entendible**, no para impedir la carrera: eso lo hace
         * el `UPDLOCK` de `sp_Facturas_Insertar`, dentro de su transacción.
         */
        const existentes: FilaFactura[] = await this.ejecutar('EXEC sp_Facturas_Listar @0, @1', [null, ventaId]);

        if (existentes.length > 0) {
            throw new ConflictException(MENSAJE_YA_TIENE_COMPROBANTE);
        }

        const filas: FilaFactura[] = await this.ejecutar('EXEC sp_Ventas_GenerarComprobante @0, @1', [ventaId, usuarioId]);

        const factura = this.deFilaFactura(filas[0]);

        /*
         * **Best-effort** (§7.4): la factura deja su propia fila con cliente, venta, totales y usuario
         * emisor. Perder este registro no deja el hecho huérfano.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_COMPROBANTE,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Facturas',
            registroAfectadoId: factura.id,
            valoresNuevos: JSON.stringify({ factura: factura.codigo, venta: factura.venta, total: factura.total }),
            descripcion: `${ACCION_COMPROBANTE}: ${factura.codigo} desde ${factura.venta ?? ventaId}.`.slice(0, 300)
        });

        return factura;
    }

    /**
     * El comprobante ya generado de una venta (#102, criterio 3).
     *
     * Existe para que la pantalla pueda **ofrecer abrirlo** después del 409. El filtro de excepciones
     * del proyecto da una forma única a todos los errores —`{ statusCode, message, path, timestamp }`—
     * y descarta cualquier campo extra, así que meter la factura dentro del 409 no habría llegado al
     * front. Cambiar el filtro es tocar un archivo que usan todos los módulos; un `GET` no.
     */
    async obtenerComprobante(ventaId: number): Promise<FacturaDeVenta | null> {
        const filas: FilaFactura[] = await this.ejecutar('EXEC sp_Facturas_Listar @0, @1', [null, ventaId]);

        return filas.length > 0 ? this.deFilaFactura(filas[0]) : null;
    }

    /**
     * Registra la devolución (#103).
     *
     * **Se devuelve la línea completa**: `DevolucionesVentas` no tiene columna de cantidad. La cantidad
     * viaja igual para poder validar el criterio 2 el día que la columna exista.
     *
     * El aumento de existencias lo hace el procedimiento **delegando** en el único escritor, y el saldo
     * de la factura baja con piso en cero **sin tocar el total**.
     */
    async registrarDevolucion(datos: RegistrarDevolucionDto, usuarioId: number, direccionIp: string | null): Promise<VentaRespuesta> {
        const filas: FilaVenta[] = await this.ejecutar('EXEC sp_DevolucionesVentas_Insertar @0, @1, @2, @3, @4', [
            datos.detalleVentaId,
            usuarioId,
            datos.motivo.trim(),
            datos.cantidad ?? null,
            datos.bodegaId ?? null
        ]);

        const venta = this.deFila(filas[0]);

        /*
         * **Best-effort** (§7.4): `DevolucionesVentas` guarda quién, cuándo y el motivo, y el movimiento
         * de inventario guarda su parte. El dato no queda huérfano si esto falla.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_DEVOLUCION,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'DevolucionesVentas',
            registroAfectadoId: datos.detalleVentaId,
            valoresNuevos: JSON.stringify({ detalleVentaId: datos.detalleVentaId, motivo: datos.motivo.trim() }),
            descripcion: `${ACCION_DEVOLUCION} ${venta.codigo}: línea ${datos.detalleVentaId}. Motivo: ${datos.motivo.trim()}`.slice(0, 300)
        });

        return venta;
    }

    /** Las devoluciones ya registradas, para que la pantalla no ofrezca dos veces la misma línea. */
    async listarDevoluciones(ventaId: number): Promise<DevolucionDeVenta[]> {
        const filas: FilaDevolucion[] = await this.ejecutar('EXEC sp_DevolucionesVentas_ListarPorVenta @0', [ventaId]);

        return filas.map((fila) => ({
            id: fila.DevolucionVentaID,
            detalleVentaId: fila.DetalleVentaID,
            productoId: fila.ProductoID,
            producto: fila.Producto,
            cantidad: Number(fila.Cantidad),
            precioUnitario: Number(fila.PrecioUnitario),
            motivo: fila.Motivo ?? null,
            fecha: enIsoUtc(fila.Fecha),
            usuarioId: fila.UsuarioID,
            usuario: fila.Usuario ?? null
        }));
    }

    /**
     * Anula la venta (#104).
     *
     * **La bitácora es obligatoria y transaccional** (T4): `Ventas` no tiene `MotivoAnulacion`, así que
     * el *por qué* **no vive en ninguna otra parte**. Si esa fila se pierde, queda una venta anulada sin
     * explicación — y el criterio 4 del #105 se queda sin fuente.
     *
     * El motivo se guarda **también en `ValoresNuevos` como JSON**, no sólo dentro del texto de la
     * descripción: así `sp_Ventas_ObtenerMotivoAnulacion` lo extrae con `JSON_VALUE` en vez de tener
     * que parsear una frase.
     */
    async anular(id: number, motivo: string, usuarioId: number, direccionIp: string | null): Promise<VentaRespuesta> {
        const texto = motivo?.trim();

        if (!texto) {
            throw new BadRequestException(MENSAJE_MOTIVO_ANULACION_VENTA);
        }

        return this.dataSource.transaction(async (manager) => {
            let filas: FilaVenta[];

            try {
                filas = (await manager.query('EXEC sp_Ventas_Anular @0, @1, @2', [id, usuarioId, texto])) as FilaVenta[];
            } catch (error) {
                /* `traducir` y no `ejecutar`: la sentencia va por el `manager` de la transacción. */
                throw this.traducir(error);
            }

            const venta = this.deFila(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_ANULACION_VENTA,
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'Ventas',
                    registroAfectadoId: venta.id,
                    valoresAnteriores: JSON.stringify({ estado: 'Confirmada' }),
                    /* El motivo, en su propia clave: el #105 lo lee con `JSON_VALUE`. */
                    valoresNuevos: JSON.stringify({ estado: venta.estado, motivo: texto }),
                    /*
                     * `varchar(300)` y CP1252: se recorta y se escribe `->`, **nunca** la flecha, que se
                     * guarda como `?` (pasó en seis tiquetes).
                     */
                    descripcion: `${ACCION_ANULACION_VENTA} ${venta.codigo}: ${venta.cliente}. Motivo: ${texto}`.slice(0, 300)
                },
                manager
            );

            return venta;
        });
    }

    /** El motivo de la anulación. Lo consume el criterio 4 del #105, que no tiene otra fuente. */
    async obtenerMotivoAnulacion(id: number): Promise<MotivoDeAnulacion | null> {
        const filas: {
            BitacoraID: number;
            UsuarioID: number;
            Usuario: string | null;
            FechaHora: Date | string | null;
            Descripcion: string | null;
            Motivo: string | null;
        }[] = await this.ejecutar('EXEC sp_Ventas_ObtenerMotivoAnulacion @0', [id]);

        if (filas.length === 0) {
            return null;
        }

        const fila = filas[0];

        return {
            bitacoraId: fila.BitacoraID,
            usuarioId: fila.UsuarioID,
            usuario: fila.Usuario ?? null,
            fechaHora: enIsoUtc(fila.FechaHora),
            descripcion: fila.Descripcion ?? null,
            motivo: fila.Motivo ?? null
        };
    }

    private deFilaFactura(fila: FilaFactura): FacturaDeVenta {
        const productos: {
            DetalleProductoFacturaID: number;
            ProductoID: number;
            Producto: string;
            CodigoInterno: string;
            Cantidad: number | string;
            PrecioUnitario: number | string;
            Importe: number | string;
        }[] = JSON.parse(fila.Productos);

        const servicios: {
            DetalleServicioFacturaID: number;
            ServicioID: number;
            Servicio: string;
            Cantidad: number | string;
            PrecioUnitario: number | string;
            Importe: number | string;
        }[] = JSON.parse(fila.Servicios);

        return {
            id: fila.FacturaID,
            codigo: fila.CodigoFactura,
            clienteId: fila.ClienteID,
            cliente: fila.Cliente,
            ventaId: fila.VentaID ?? null,
            venta: fila.Venta ?? null,
            ordenTrabajoId: fila.OrdenTrabajoID ?? null,
            fechaHora: enIsoUtc(fila.FechaHora),
            subtotal: Number(fila.Subtotal),
            impuestos: Number(fila.Impuestos),
            descuentos: Number(fila.Descuentos),
            total: Number(fila.Total),
            saldoPendiente: Number(fila.SaldoPendiente),
            estadoId: fila.EstadoFacturaID,
            estado: fila.Estado ?? null,
            productos: productos.map((linea) => ({
                id: linea.DetalleProductoFacturaID,
                productoId: linea.ProductoID,
                producto: linea.Producto,
                codigoInterno: linea.CodigoInterno,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
                importe: Number(linea.Importe)
            })),
            servicios: servicios.map((linea) => ({
                id: linea.DetalleServicioFacturaID,
                servicioId: linea.ServicioID,
                servicio: linea.Servicio,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
                importe: Number(linea.Importe)
            }))
        };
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
            estaAnulada: Boolean(fila.EstaAnulada),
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

        /* #104 — los rechazos de la anulación. */
        if (numero === 51841) {
            return new BadRequestException(message ?? MENSAJE_MOTIVO_ANULACION_VENTA);
        }

        /* §2.c. **409**: la venta existe; su historia no admite anularla sin duplicar existencias. */
        if (numero === 51842) {
            return new ConflictException(message ?? MENSAJE_VENTA_CON_DEVOLUCIONES);
        }

        /* Criterio 4. **409**: hay que anular la factura, no la venta. */
        if (numero === 51843) {
            return new ConflictException(message ?? MENSAJE_FACTURA_YA_PAGADA);
        }

        if (numero === 51844) {
            return new ConflictException(message ?? MENSAJE_VENTA_YA_ANULADA);
        }

        /* #103 — los rechazos de la devolución. */
        if (numero === 51831) {
            return new BadRequestException(message ?? MENSAJE_MOTIVO_DEVOLUCION_REQUERIDO);
        }

        if (numero === 51832) {
            return new NotFoundException(message ?? MENSAJE_LINEA_INEXISTENTE);
        }

        /* Criterio 2. **409**: la cantidad está bien formada; lo que no admite es superar lo vendido. */
        if (numero === 51833) {
            return new ConflictException(message ?? MENSAJE_CANTIDAD_SUPERA_VENDIDA);
        }

        if (numero === 51834) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_DEVUELTA_INVALIDA);
        }

        /* Criterio 4. **409**: el estado de la venta no admite la operación. */
        if (numero === 51835) {
            return new ConflictException(message ?? MENSAJE_VENTA_ANULADA_DEVOLUCION);
        }

        if (numero === 51836) {
            return new ConflictException(message ?? MENSAJE_SIN_BODEGA_DEVOLUCION);
        }

        if (numero === 51837) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_TIPO_DEVOLUCION);
        }

        if (numero === 51838) {
            return new ConflictException(message ?? MENSAJE_LINEA_YA_DEVUELTA);
        }

        if (numero === 51839) {
            return new ConflictException(message ?? MENSAJE_FACTURA_PAGADA);
        }

        /* Criterio 1 del #102. **409**: la venta existe; su estado no admite facturarla. */
        if (numero === 51820) {
            return new ConflictException(message ?? MENSAJE_SOLO_VENTA_CONFIRMADA);
        }

        /* El `51902` de facturación: la carrera que el `UPDLOCK` atrapó. */
        if (numero === 51902) {
            return new ConflictException(message ?? MENSAJE_YA_TIENE_COMPROBANTE);
        }

        if (numero === 51812) {
            return new ConflictException(message ?? MENSAJE_VENTA_ANULADA);
        }

        return error;
    }
}
