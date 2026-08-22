import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AgregarProductoFacturaDto, AgregarServicioFacturaDto, CrearFacturaDto } from './dto/factura.dto';
import { AnularFacturaDto } from './dto/anular-factura.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_ANULACION_FACTURA,
    MENSAJE_FACTURA_YA_ANULADA,
    MENSAJE_MOTIVO_ANULACION_FACTURA,
    ACCION_CAMBIO_ESTADO,
    ESTADOS_FACTURA,
    MENSAJE_FACTURAS_NO_SE_ELIMINAN,
    MENSAJE_PAGADA_NO_SE_ELIMINA,
    ACCION_LINEA_AGREGADA,
    MENSAJE_CANTIDAD_O_PRECIO,
    MENSAJE_CLIENTE_INEXISTENTE,
    MENSAJE_DESCUENTO_SOBRE_LIMITE,
    MENSAJE_FACTURA_INEXISTENTE,
    MENSAJE_FALTA_ESTADO,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MENSAJE_SERVICIO_INEXISTENTE,
    MENSAJE_SIN_DETALLE,
    MENSAJE_SOLO_PENDIENTE,
    MENSAJE_VENTA_YA_FACTURADA,
    MODULO_BITACORA,
    PERMISO_APLICAR_DESCUENTO
} from './mensajes';

/** SQL Server **descarta el desplazamiento** al convertir a `datetime2` (§11.3). */
const aUtc = (valor: string): string => new Date(valor).toISOString();

export interface LineaDeFactura {
    id: number;
    referenciaId: number;
    nombre: string;
    codigoInterno: string | null;
    cantidad: number;
    precioUnitario: number;
    importe: number;
}

export interface FacturaRespuesta {
    id: number;
    codigo: string;
    clienteId: number;
    cliente: string;
    ordenTrabajoId: number | null;
    ordenTrabajo: string | null;
    ventaId: number | null;
    venta: string | null;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number;
    estado: string | null;
    usuarioEmiteId: number;
    usuarioEmite: string | null;
    /** #110, criterio 1 — calculado de las dos columnas nullable. */
    origen: string;
    /**
     * #110, criterio 3 — **la mitad que sí se puede.** «Vencida» no es computable: `Facturas` no tiene
     * fecha de vencimiento ni plazo de crédito.
     */
    tieneSaldo: boolean;
    diasDesdeEmision: number;
    productos: LineaDeFactura[];
    servicios: LineaDeFactura[];
    /** #110, criterio 4 — los pagos aplicados **con su forma de pago**. */
    pagos: PagoAplicado[];
}

/** Un pago aplicado a la factura (#110, criterio 4). */
export interface PagoAplicado {
    id: number;
    monto: number;
    formaPagoId: number;
    formaPago: string | null;
    numeroReferencia: string | null;
    fechaHora: string | null;
    observaciones: string | null;
    recibio: string | null;
}

export interface FiltrosDeFacturas {
    clienteId?: number;
    estadoFacturaId?: number;
    desde?: string;
    hasta?: string;
    soloConSaldo?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

export interface PaginaDeFacturas {
    total: number;
    pagina: number;
    tamanioPagina: number;
    facturas: FacturaRespuesta[];
}

/** Los datos del taller del criterio 2, **desde `ConfiguracionesGenerales`** y no de una constante. */
/** El motivo de la anulación, **leído de la bitácora**: `Facturas` no tiene la columna (#108 §2.b). */
export interface MotivoDeAnulacionFactura {
    bitacoraId: number;
    usuarioId: number;
    usuario: string | null;
    fechaHora: string | null;
    descripcion: string | null;
    motivo: string | null;
}

/**
 * La factura lista para imprimir (#109).
 *
 * Sale de **una sola consulta**: un documento armado con tres llamadas puede quedar con la cabecera de
 * una factura y el detalle de otra si algo cambia en el medio.
 */
export interface FacturaParaImpresion {
    id: number;
    codigo: string;
    fechaHora: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estado: string | null;
    /** Criterio 2: para que la anulada no se confunda con una válida. */
    estaAnulada: boolean;
    motivoAnulacion: string | null;
    usuarioEmite: string | null;
    cliente: { nombre: string; identificacion: string | null; telefono: string | null; correo: string | null; direccion: string | null };
    taller: { nombre: string | null; identificacion: string | null; direccion: string | null; telefono: string | null; correo: string | null; moneda: string | null; logotipo: string | null };
    origen: { venta: string | null; ordenTrabajo: string | null };
    /** §2.b: sale de los pagos. `null` cuando la factura todavía no tiene ninguno. */
    formasDePago: string | null;
    servicios: { referenciaId: number; nombre: string; cantidad: number; precioUnitario: number; importe: number }[];
    productos: { referenciaId: number; nombre: string; codigoInterno: string | null; cantidad: number; precioUnitario: number; importe: number }[];
}

export interface DatosDelTaller {
    nombreTaller: string | null;
    identificacionJuridica: string | null;
    direccion: string | null;
    telefono: string | null;
    correo: string | null;
    moneda: string | null;
    limiteDescuentos: number;
    porcentajeImpuestoDefault: number;
}

interface FilaFactura {
    FacturaID: number;
    CodigoFactura: string;
    ClienteID: number;
    Cliente: string;
    OrdenTrabajoID: number | null;
    OrdenTrabajo: string | null;
    VentaID: number | null;
    Venta: string | null;
    FechaHora: Date | string | null;
    Subtotal: number | string;
    Impuestos: number | string;
    Descuentos: number | string;
    Total: number | string;
    SaldoPendiente: number | string;
    EstadoFacturaID: number;
    Estado: string | null;
    UsuarioEmiteID: number;
    UsuarioEmite: string | null;
    Origen?: string;
    TieneSaldo?: boolean;
    DiasDesdeEmision?: number;
    TotalRegistros?: number;
    Pagos?: string;
    Productos: string;
    Servicios: string;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Facturación (#106, y base del #107 al #110).
 *
 * **`sp_Facturas_Insertar` es el único procedimiento que inserta en `Facturas`**, y lo comparte con el
 * #102 —que lo creó, porque va antes en el orden de trabajo—. Este módulo lo extiende, no lo duplica.
 */
@Injectable()
export class FacturasService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    async obtenerDatosDelTaller(): Promise<DatosDelTaller> {
        const filas: {
            NombreTaller: string | null;
            IdentificacionJuridica: string | null;
            Direccion: string | null;
            Telefono: string | null;
            Correo: string | null;
            Moneda: string | null;
            LimiteDescuentos: number | string;
            PorcentajeImpuestoDefault: number | string;
        }[] = await this.ejecutar('EXEC sp_Facturas_ObtenerDatosTaller', []);

        const fila = filas[0];

        return {
            nombreTaller: fila?.NombreTaller ?? null,
            identificacionJuridica: fila?.IdentificacionJuridica ?? null,
            direccion: fila?.Direccion ?? null,
            telefono: fila?.Telefono ?? null,
            correo: fila?.Correo ?? null,
            moneda: fila?.Moneda ?? null,
            limiteDescuentos: Number(fila?.LimiteDescuentos ?? 0),
            porcentajeImpuestoDefault: Number(fila?.PorcentajeImpuestoDefault ?? 0)
        };
    }

    async listarEstados(): Promise<{ estadoFacturaId: number; nombre: string }[]> {
        const filas: { EstadoFacturaID: number; Nombre: string }[] = await this.ejecutar('EXEC sp_Facturas_ListarEstados', []);

        return filas.map((fila) => ({ estadoFacturaId: fila.EstadoFacturaID, nombre: fila.Nombre }));
    }

    /** La lista con sus filtros, **paginada en SQL** (#110, criterios 1, 2 y 3). */
    async listar(filtros: FiltrosDeFacturas = {}): Promise<PaginaDeFacturas> {
        const filas: FilaFactura[] = await this.ejecutar('EXEC sp_Facturas_Listar @0, @1, @2, @3, @4, @5, @6, @7, @8', [
            null,
            null,
            filtros.clienteId ?? null,
            filtros.estadoFacturaId ?? null,
            filtros.desde ?? null,
            filtros.hasta ?? null,
            filtros.soloConSaldo ? 1 : 0,
            filtros.pagina ?? 1,
            filtros.tamanioPagina ?? 25
        ]);

        return {
            total: Number(filas[0]?.TotalRegistros ?? 0),
            pagina: filtros.pagina ?? 1,
            tamanioPagina: filtros.tamanioPagina ?? 25,
            facturas: filas.map((fila) => this.deFila(fila))
        };
    }

    async obtener(id: number): Promise<FacturaRespuesta> {
        const filas: FilaFactura[] = await this.ejecutar('EXEC sp_Facturas_Listar @0, @1', [id, null]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_FACTURA_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Emite la factura (#106, criterios 1 al 6).
     *
     * **La autorización del criterio 3 sale del permiso de la sesión**, no del cuerpo — y es la clave
     * del módulo de ventas, no una nueva: dos claves para el mismo descuento dejarían la mitad de los
     * roles autorizando y la otra mitad no.
     */
    async crear(datos: CrearFacturaDto, actual: { usuarioId: number; permisos: string[] }, direccionIp: string | null): Promise<FacturaRespuesta> {
        const filas: { FacturaID: number }[] = await this.ejecutar(
            'DECLARE @id INT; EXEC sp_Facturas_Insertar @ClienteID = @0, @UsuarioEmiteID = @1, @Productos = @2, @Servicios = @3, @VentaID = @4, @OrdenTrabajoID = @5, @FechaHora = @6, @Subtotal = NULL, @Impuestos = @7, @Descuentos = @8, @Total = NULL, @PermiteDescuento = @9, @FacturaID = @id OUTPUT; SELECT FacturaID = @id;',
            [
                datos.clienteId,
                actual.usuarioId,
                datos.productos?.length ? JSON.stringify(datos.productos) : null,
                datos.servicios?.length ? JSON.stringify(datos.servicios) : null,
                datos.ventaId ?? null,
                datos.ordenTrabajoId ?? null,
                /* `aUtc` **antes** del procedimiento (§11.3). */
                datos.fechaHora ? aUtc(datos.fechaHora) : null,
                datos.impuestos ?? 0,
                datos.descuentos ?? 0,
                actual.permisos.includes(PERMISO_APLICAR_DESCUENTO) ? 1 : 0
            ]
        );

        const factura = await this.obtener(filas[0].FacturaID);

        /*
         * **Best-effort** (§7.4): la factura deja su propia fila con cliente, fecha, totales y usuario
         * emisor. Perder este registro no deja el hecho huérfano.
         */
        await this.bitacoras.registrar({
            usuarioId: actual.usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Facturas',
            registroAfectadoId: factura.id,
            valoresNuevos: JSON.stringify({ codigo: factura.codigo, cliente: factura.cliente, total: factura.total }),
            /* `varchar(300)` y CP1252: se recorta y se escribe `->`, nunca la flecha (§11.7). */
            descripcion: `${ACCION_ALTA} ${factura.codigo}: ${factura.cliente}, total ${factura.total}.`.slice(0, 300)
        });

        return factura;
    }

    /** Criterio 6 — sólo sobre una factura **pendiente**. */
    async agregarProducto(id: number, datos: AgregarProductoFacturaDto, usuarioId: number, direccionIp: string | null): Promise<FacturaRespuesta> {
        const filas: FilaFactura[] = await this.ejecutar('EXEC sp_DetalleProductosXFacturas_Insertar @0, @1, @2, @3', [
            id,
            datos.productoId,
            datos.cantidad,
            datos.precioUnitario
        ]);

        await this.auditarLinea(id, usuarioId, direccionIp, { productoId: datos.productoId, cantidad: datos.cantidad });

        return this.deFila(filas[0]);
    }

    async agregarServicio(id: number, datos: AgregarServicioFacturaDto, usuarioId: number, direccionIp: string | null): Promise<FacturaRespuesta> {
        const filas: FilaFactura[] = await this.ejecutar('EXEC sp_DetalleServiciosXFacturas_Insertar @0, @1, @2, @3', [
            id,
            datos.servicioId,
            datos.cantidad,
            datos.precioUnitario
        ]);

        await this.auditarLinea(id, usuarioId, direccionIp, { servicioId: datos.servicioId, cantidad: datos.cantidad });

        return this.deFila(filas[0]);
    }

    private async auditarLinea(facturaId: number, usuarioId: number, direccionIp: string | null, detalle: Record<string, unknown>): Promise<void> {
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_LINEA_AGREGADA,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Facturas',
            registroAfectadoId: facturaId,
            valoresNuevos: JSON.stringify(detalle),
            descripcion: `${ACCION_LINEA_AGREGADA} ${facturaId}: ${JSON.stringify(detalle)}`.slice(0, 300)
        });
    }

    /**
     * Recalcula el estado y el saldo de la factura (#107, criterios 1 al 6).
     *
     * **Éste es el único camino por el que se escribe `Facturas.SaldoPendiente`.** El #103, el #104, el
     * #106 y los pagos del #111 y del #112 delegan en el mismo procedimiento: con tres escritores, el
     * saldo terminaría dependiendo de cuál corrió último.
     *
     * El saldo **se recalcula desde los pagos**, no se resta (§2.b): un doble llamado o un reintento
     * dejarían el saldo mal sin forma de notarlo. Verificado: llamarlo dos veces no cambia nada.
     *
     * La bitácora del criterio 5 es **best-effort** (§7.4): el estado y el saldo quedan en la propia
     * factura, así que perder el registro no deja el hecho huérfano — sí pierde el «de qué a qué», que
     * es lo que el criterio pide, y por eso se registra siempre que cambie.
     */
    async actualizarEstadoYSaldo(
        id: number,
        usuarioId: number,
        direccionIp: string | null,
        estadoForzado?: string
    ): Promise<FacturaRespuesta> {
        if (estadoForzado && !ESTADOS_FACTURA.includes(estadoForzado as (typeof ESTADOS_FACTURA)[number])) {
            throw new BadRequestException(`El estado '${estadoForzado}' no es válido.`);
        }

        const filas: { EstadoAnterior: string | null; EstadoNuevo: string | null; SaldoNuevo: number | string }[] = await this.ejecutar(
            'DECLARE @a VARCHAR(100), @n VARCHAR(100), @s DECIMAL(12,2); EXEC sp_Facturas_ActualizarEstadoYSaldo @FacturaID = @0, @EstadoForzado = @1, @EstadoAnterior = @a OUTPUT, @EstadoNuevo = @n OUTPUT, @SaldoNuevo = @s OUTPUT; SELECT EstadoAnterior = @a, EstadoNuevo = @n, SaldoNuevo = @s;',
            [id, estadoForzado ?? null]
        );

        const cambio = filas[0];

        /* Criterio 5: **sólo si cambió**. Registrar «de Pagada a Pagada» ensucia la bitácora. */
        if (cambio && cambio.EstadoAnterior !== cambio.EstadoNuevo) {
            await this.bitacoras.registrar({
                usuarioId,
                direccionIp,
                modulo: MODULO_BITACORA,
                accion: ACCION_CAMBIO_ESTADO,
                tipoOperacion: 'UPDATE',
                tablaAfectada: 'Facturas',
                registroAfectadoId: id,
                valoresAnteriores: JSON.stringify({ estado: cambio.EstadoAnterior }),
                valoresNuevos: JSON.stringify({ estado: cambio.EstadoNuevo, saldo: Number(cambio.SaldoNuevo) }),
                /* `->` y no la flecha: CP1252 la guarda como `?` (§11.7). */
                descripcion: `${ACCION_CAMBIO_ESTADO}: ${cambio.EstadoAnterior ?? '—'} -> ${cambio.EstadoNuevo ?? '—'}. Saldo ${Number(cambio.SaldoNuevo)}.`.slice(0, 300)
            });
        }

        return this.obtener(id);
    }

    /**
     * Criterio 4 — **no hay borrado, y menos de una factura pagada.**
     *
     * No existe `sp_Facturas_Eliminar`: el proyecto anula (#108). Este método existe para que el
     * intento reciba una respuesta con sentido en vez de un 404 de ruta.
     */
    async validarEliminable(id: number): Promise<never> {
        await this.ejecutar('EXEC sp_Facturas_ValidarEliminable @0', [id]);

        /* El procedimiento siempre lanza; esto es para que el tipo cierre. */
        throw new ConflictException(MENSAJE_FACTURAS_NO_SE_ELIMINAN);
    }

    /**
     * Anula la factura (#108).
     *
     * **La bitácora es obligatoria y transaccional** (T4): `Facturas` no tiene `MotivoAnulacion`, así
     * que el *por qué* no vive en ninguna otra parte — y el #110 tiene que poder mostrarlo.
     *
     * **No toca el inventario ni los pagos**: ver el encabezado del bloque #108 en `facturas.sql`.
     */
    async anular(id: number, datos: AnularFacturaDto, usuarioId: number, direccionIp: string | null): Promise<FacturaRespuesta> {
        const motivo = datos.motivo?.trim();

        if (!motivo) {
            throw new BadRequestException(MENSAJE_MOTIVO_ANULACION_FACTURA);
        }

        return this.dataSource.transaction(async (manager) => {
            let filas: FilaFactura[];

            try {
                filas = (await manager.query('EXEC sp_Facturas_Anular @0, @1, @2', [id, usuarioId, motivo])) as FilaFactura[];
            } catch (error) {
                /* `traducir` y no `ejecutar`: la sentencia va por el `manager` de la transacción. */
                throw this.traducir(error);
            }

            const factura = this.deFila(filas[0]);

            await this.bitacoras.registrarObligatorio(
                {
                    usuarioId,
                    direccionIp,
                    modulo: MODULO_BITACORA,
                    accion: ACCION_ANULACION_FACTURA,
                    tipoOperacion: 'UPDATE',
                    tablaAfectada: 'Facturas',
                    registroAfectadoId: factura.id,
                    valoresAnteriores: JSON.stringify({ estado: 'antes de anular' }),
                    /* El motivo, en su propia clave: el #110 lo extrae con `JSON_VALUE`. */
                    valoresNuevos: JSON.stringify({ estado: factura.estado, motivo }),
                    /* `varchar(300)` y CP1252: se recorta y se escribe `->`, nunca la flecha (§11.7). */
                    descripcion: `${ACCION_ANULACION_FACTURA} ${factura.codigo}: ${factura.cliente}. Motivo: ${motivo}`.slice(0, 300)
                },
                manager
            );

            return factura;
        });
    }

    /** El motivo de la anulación. Lo consume el #110, que no tiene otra fuente. */
    async obtenerMotivoAnulacion(id: number): Promise<MotivoDeAnulacionFactura | null> {
        const filas: {
            BitacoraID: number;
            UsuarioID: number;
            Usuario: string | null;
            FechaHora: Date | string | null;
            Descripcion: string | null;
            Motivo: string | null;
        }[] = await this.ejecutar('EXEC sp_Facturas_ObtenerMotivoAnulacion @0', [id]);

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

    /**
     * La factura lista para imprimir (#109, criterios 1 al 6).
     *
     * **No genera el PDF.** El documento se arma en el navegador y se imprime con el diálogo del
     * sistema —«Guardar como PDF»—, que es lo que evita meter una dependencia nueva. Ver la decisión
     * completa en el PR del #109.
     */
    async obtenerParaImpresion(id: number): Promise<FacturaParaImpresion> {
        const filas: {
            FacturaID: number;
            CodigoFactura: string;
            FechaHora: Date | string | null;
            Subtotal: number | string;
            Impuestos: number | string;
            Descuentos: number | string;
            Total: number | string;
            SaldoPendiente: number | string;
            Estado: string | null;
            EstaAnulada: boolean;
            MotivoAnulacion: string | null;
            UsuarioEmite: string | null;
            Cliente: string;
            ClienteIdentificacion: string | null;
            ClienteTelefono: string | null;
            ClienteCorreo: string | null;
            ClienteDireccion: string | null;
            Taller: string | null;
            TallerIdentificacion: string | null;
            TallerDireccion: string | null;
            TallerTelefono: string | null;
            TallerCorreo: string | null;
            TallerMoneda: string | null;
            TallerLogotipo: string | null;
            Venta: string | null;
            OrdenTrabajo: string | null;
            FormasDePago: string | null;
            Servicios: string;
            Productos: string;
        }[] = await this.ejecutar('EXEC sp_Facturas_ObtenerParaImpresion @0', [id]);

        const fila = filas[0];

        const servicios: { ServicioID: number; Servicio: string; Cantidad: number | string; PrecioUnitario: number | string; Importe: number | string }[] =
            JSON.parse(fila.Servicios);
        const productos: {
            ProductoID: number;
            Producto: string;
            CodigoInterno: string;
            Cantidad: number | string;
            PrecioUnitario: number | string;
            Importe: number | string;
        }[] = JSON.parse(fila.Productos);

        return {
            id: fila.FacturaID,
            codigo: fila.CodigoFactura,
            fechaHora: enIsoUtc(fila.FechaHora),
            subtotal: Number(fila.Subtotal),
            impuestos: Number(fila.Impuestos),
            descuentos: Number(fila.Descuentos),
            total: Number(fila.Total),
            saldoPendiente: Number(fila.SaldoPendiente),
            estado: fila.Estado ?? null,
            estaAnulada: Boolean(fila.EstaAnulada),
            motivoAnulacion: fila.MotivoAnulacion ?? null,
            usuarioEmite: fila.UsuarioEmite ?? null,
            cliente: {
                nombre: fila.Cliente,
                /* §11.2: las claves nulas del `FOR JSON` y el contrato que promete `null`. */
                identificacion: fila.ClienteIdentificacion ?? null,
                telefono: fila.ClienteTelefono ?? null,
                correo: fila.ClienteCorreo ?? null,
                direccion: fila.ClienteDireccion ?? null
            },
            taller: {
                nombre: fila.Taller ?? null,
                identificacion: fila.TallerIdentificacion ?? null,
                direccion: fila.TallerDireccion ?? null,
                telefono: fila.TallerTelefono ?? null,
                correo: fila.TallerCorreo ?? null,
                moneda: fila.TallerMoneda ?? null,
                /* Criterio 3: puede venir nula, y entonces el documento sale sin logotipo. */
                logotipo: fila.TallerLogotipo ?? null
            },
            origen: { venta: fila.Venta ?? null, ordenTrabajo: fila.OrdenTrabajo ?? null },
            formasDePago: fila.FormasDePago ?? null,
            servicios: servicios.map((linea) => ({
                referenciaId: linea.ServicioID,
                nombre: linea.Servicio,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
                importe: Number(linea.Importe)
            })),
            productos: productos.map((linea) => ({
                referenciaId: linea.ProductoID,
                nombre: linea.Producto,
                codigoInterno: linea.CodigoInterno ?? null,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
                importe: Number(linea.Importe)
            }))
        };
    }

    private deFila(fila: FilaFactura): FacturaRespuesta {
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
            /* §11.2: las claves nulas no vienen en el JSON y el contrato promete `null`. */
            ordenTrabajoId: fila.OrdenTrabajoID ?? null,
            ordenTrabajo: fila.OrdenTrabajo ?? null,
            ventaId: fila.VentaID ?? null,
            venta: fila.Venta ?? null,
            fechaHora: enIsoUtc(fila.FechaHora),
            subtotal: Number(fila.Subtotal),
            impuestos: Number(fila.Impuestos),
            descuentos: Number(fila.Descuentos),
            total: Number(fila.Total),
            saldoPendiente: Number(fila.SaldoPendiente),
            estadoId: fila.EstadoFacturaID,
            estado: fila.Estado ?? null,
            usuarioEmiteId: fila.UsuarioEmiteID,
            usuarioEmite: fila.UsuarioEmite ?? null,
            origen: fila.Origen ?? 'Servicios independientes',
            tieneSaldo: Boolean(fila.TieneSaldo),
            diasDesdeEmision: Number(fila.DiasDesdeEmision ?? 0),
            pagos: (JSON.parse(fila.Pagos ?? '[]') as {
                PagoFacturaID: number;
                Monto: number | string;
                FormaPagoID: number;
                FormaPago: string | null;
                NumeroReferencia: string | null;
                FechaHora: string | null;
                Observaciones: string | null;
                Recibio: string | null;
            }[]).map((pago) => ({
                id: pago.PagoFacturaID,
                monto: Number(pago.Monto),
                formaPagoId: pago.FormaPagoID,
                /* §11.2: las claves nulas no vienen en el `FOR JSON`. */
                formaPago: pago.FormaPago ?? null,
                numeroReferencia: pago.NumeroReferencia ?? null,
                /* Dentro de `FOR JSON PATH` la fecha viaja **sin zona** (§11.3). */
                fechaHora: enIsoUtc(pago.FechaHora),
                observaciones: pago.Observaciones ?? null,
                recibio: pago.Recibio ?? null
            })),
            productos: productos.map((linea) => ({
                id: linea.DetalleProductoFacturaID,
                referenciaId: linea.ProductoID,
                nombre: linea.Producto,
                codigoInterno: linea.CodigoInterno ?? null,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
                importe: Number(linea.Importe)
            })),
            servicios: servicios.map((linea) => ({
                id: linea.DetalleServicioFacturaID,
                referenciaId: linea.ServicioID,
                nombre: linea.Servicio,
                codigoInterno: null,
                cantidad: Number(linea.Cantidad),
                precioUnitario: Number(linea.PrecioUnitario),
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

    /** Los `519xx` del módulo (§4.3 de la guía). */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 51901) {
            return new NotFoundException(message ?? MENSAJE_CLIENTE_INEXISTENTE);
        }

        /* **409**: la venta existe; lo que no admite es una segunda factura (§ criterio 3 del #102). */
        if (numero === 51902) {
            return new ConflictException(message ?? MENSAJE_VENTA_YA_FACTURADA);
        }

        if (numero === 51903) {
            return new BadRequestException(message ?? MENSAJE_SIN_DETALLE);
        }

        /* **500**: no es culpa de quien pide; es el catálogo sin sembrar. */
        if (numero === 51904) {
            return new InternalServerErrorException(message ?? MENSAJE_FALTA_ESTADO);
        }

        /*
         * Criterio 3. **409**: el descuento está bien formado; lo que no admite la operación es que
         * supere el límite **sin la clave**. Con `ventas/aplicar-descuento` la misma petición pasa.
         */
        if (numero === 51905) {
            return new ConflictException(message ?? MENSAJE_DESCUENTO_SOBRE_LIMITE);
        }

        if (numero === 51906) {
            return new NotFoundException(message ?? MENSAJE_FACTURA_INEXISTENTE);
        }

        /* **409**: el estado de la factura no admite que le cambien el detalle. */
        if (numero === 51907) {
            return new ConflictException(message ?? MENSAJE_SOLO_PENDIENTE);
        }

        if (numero === 51908) {
            return new BadRequestException(message ?? MENSAJE_CANTIDAD_O_PRECIO);
        }

        if (numero === 51909) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        if (numero === 51910) {
            return new NotFoundException(message ?? MENSAJE_SERVICIO_INEXISTENTE);
        }

        /* #108 — los rechazos de la anulación. */
        if (numero === 51913) {
            return new BadRequestException(message ?? MENSAJE_MOTIVO_ANULACION_FACTURA);
        }

        if (numero === 51914) {
            return new ConflictException(message ?? MENSAJE_FACTURA_YA_ANULADA);
        }

        /* Criterio 4 del #107. **409**: la petición es válida; el estado no la admite. */
        if (numero === 51911) {
            return new ConflictException(message ?? MENSAJE_PAGADA_NO_SE_ELIMINA);
        }

        if (numero === 51912) {
            return new ConflictException(message ?? MENSAJE_FACTURAS_NO_SE_ELIMINAN);
        }

        return error;
    }
}
