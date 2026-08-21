import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CLIENTE_CON_INFORMACION, MENSAJE_CLIENTE_INEXISTENTE, MENSAJE_IDENTIFICACION_REPETIDA, MENSAJE_TIPO_INVALIDO } from './mensajes';
import { enIsoUtc } from '../../common/fechas';

/** Forma que consume el front. Es la misma para todas las operaciones del módulo. */
export interface ClienteRespuesta {
    id: number;
    /** `'Fisico'` o `'Juridico'`, sin tilde: es el valor de la base, no la etiqueta. */
    tipoCliente: string;
    identificacion: string;
    nombre: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    activo: boolean;
    /** ISO 8601 con `Z`. La pone la base con su DEFAULT; la API nunca la escribe. */
    fechaRegistro: string | null;
}

/* --- Historial del cliente (#43). Una forma por pestaña. --- */

/** Criterio 2: placa, marca, modelo, año y estado. Marca y modelo ya vienen como texto. */
export interface VehiculoDelCliente {
    id: number;
    placa: string;
    marca: string;
    modelo: string;
    /** Admite NULL en la tabla. La pantalla muestra un guion; inventar un año es peor. */
    anio: number | null;
    activo: boolean;
}

/** Criterio 3: fecha, vehículo, estado y total de cada orden de trabajo. */
export interface ReparacionDelCliente {
    id: number;
    codigo: string;
    fechaApertura: string | null;
    fechaEstimadaEntrega: string | null;
    prioridad: string;
    vehiculoId: number;
    placa: string;
    marca: string;
    modelo: string;
    estado: string;
    /**
     * La suma del detalle de la orden —repuestos + servicios—, **no** el total de la
     * factura: ver el comentario de `sp_Clientes_ListarReparaciones`.
     *
     * `null` cuando la orden no tiene ningún detalle cargado. **No es 0**: un cero diría
     * "este trabajo no cuesta nada", que es distinto de "todavía no se cargó qué lleva".
     */
    total: number | null;
}

export interface PagoDeFactura {
    id: number;
    monto: number;
    fecha: string | null;
    numeroReferencia: string | null;
    formaPago: string | null;
}

/** Criterio 4: número, fecha, total, saldo y estado, con sus pagos. */
export interface FacturaDelCliente {
    id: number;
    codigo: string;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estado: string;
    /** Anidados, no en un segundo recordset: `query()` sólo entrega el primero. */
    pagos: PagoDeFactura[];
}

/** La pestaña «Compras» del criterio 1. En la base son `Ventas` — ver §2.b del #43. */
export interface CompraDelCliente {
    id: number;
    codigo: string;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    estado: string;
    formaPago: string | null;
}

/**
 * Lo que devuelve el endpoint de facturación. `totalAdeudado` es `SUM(SaldoPendiente)` y lo
 * calcula la API sobre lo que ya recibió, en vez de venir repetido en cada fila: el mismo
 * número en N filas invita a que alguien lea el de una fila cualquiera y lo tome por el
 * total. El criterio 4 lo pide "visible", y así la pantalla no tiene que derivarlo.
 */
export interface FacturacionDelCliente {
    facturas: FacturaDelCliente[];
    totalAdeudado: number;
}

/** Fila de `Clientes` tal cual la devuelven los procedimientos. */
interface FilaCliente {
    ClienteID: number;
    TipoCliente: string;
    Identificacion: string;
    Nombre: string;
    Telefono: string | null;
    Correo: string | null;
    Direccion: string | null;
    Estado: boolean;
    FechaRegistro: Date | null;
}

/* --- Las filas crudas del historial, tal cual salen de sus procedimientos. --- */

interface FilaVehiculoDelCliente {
    VehiculoID: number;
    Placa: string;
    Marca: string;
    Modelo: string;
    Anio: number | null;
    Estado: boolean;
}

interface FilaReparacionDelCliente {
    OrdenTrabajoID: number;
    CodigoOrdenTrabajo: string;
    FechaApertura: Date | null;
    FechaEstimadaEntrega: Date | null;
    Prioridad: string;
    VehiculoID: number;
    Placa: string;
    Marca: string;
    Modelo: string;
    Estado: string;
    /** `decimal` llega como cadena en algunos drivers; por eso el `Number()` al mapear. */
    Total: number | string | null;
}

interface FilaPagoJson {
    PagoFacturaID: number;
    Monto: number | string;
    FechaHora: string | null;
    NumeroReferencia: string | null;
    FormaPago: string | null;
}

interface FilaFacturaJson {
    FacturaID: number;
    CodigoFactura: string;
    FechaHora: string | null;
    Subtotal: number | string;
    Impuestos: number | string;
    Descuentos: number | string;
    Total: number | string;
    SaldoPendiente: number | string;
    Estado: string;
    Pagos: FilaPagoJson[];
}

interface FilaVentaJson {
    VentaID: number;
    CodigoVenta: string;
    FechaHora: string | null;
    Subtotal: number | string;
    Impuestos: number | string;
    Descuentos: number | string;
    Total: number | string;
    Estado: string;
    FormaPago: string | null;
}

/**
 * ISO 8601 con `Z`, o `null`. Un solo lugar para la conversión, por lo que costó el #31:
 * la base guarda en UTC, la conexión lleva `useUTC: true` y de acá en adelante el instante
 * es correcto. El navegador formatea con `toLocaleString()`.
 */
/*
 * Las fechas que viajan dentro de un `FOR JSON PATH` llegan **sin zona**, y tomarlas como
 * hora local corría el valor seis horas. Ver `common/fechas.ts`.
 */
const enIso = enIsoUtc;

/**
 * El texto que redactó el `THROW` del procedimiento, para los errores cuyo mensaje es el
 * útil. Mismo motivo que en `RolesService`: TypeORM prefija `'Error: '` cuando el `THROW`
 * viene del procedimiento invocado directamente.
 */
function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * **Todo** lo que este servicio hace contra `Clientes` pasa por los procedimientos de
 * `sql/procedimientos/clientes.sql`: las escrituras desde la #40 (criterio 6) y las
 * lecturas desde la #42, que las pasó a `sp_Clientes_Listar`. El repositorio de TypeORM
 * queda inyectado sólo por la entidad —el módulo la registra— y no emite ninguna consulta.
 *
 * Que las dos lecturas —la lista y la fila suelta— salgan del **mismo** procedimiento es
 * deliberado: un solo mapeo, `deFila`, y no dos formas de la misma fila que se
 * desincronizan cuando alguien agrega una columna. Es el camino que recorrieron usuarios
 * (#34) y roles (#37).
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class ClientesService {
    constructor(private readonly dataSource: DataSource) {}

    private deFila(fila: FilaCliente): ClienteRespuesta {
        return {
            id: fila.ClienteID,
            tipoCliente: fila.TipoCliente,
            identificacion: fila.Identificacion,
            nombre: fila.Nombre,
            telefono: fila.Telefono,
            correo: fila.Correo,
            direccion: fila.Direccion,
            activo: Boolean(fila.Estado),
            fechaRegistro: fila.FechaRegistro ? new Date(fila.FechaRegistro).toISOString() : null
        };
    }

    /**
     * La lista completa, por `sp_Clientes_Listar` (criterio 6 de la #42).
     *
     * **Una sola consulta**: el cliente no tiene listas asociadas que resolver —a
     * diferencia de un usuario con sus roles—, así que la grilla no dispara una consulta
     * por fila.
     *
     * **No filtra ni pagina.** El buscador del criterio 1 de la #42 es del cliente:
     * PrimeReact filtra con `removeAccents` de los dos lados, así que `'jose'` encuentra
     * `'José'` sin escribir una línea, y en SQL Server eso dependería del *collation*.
     *
     * **Tampoco filtra por estado**: un cliente desactivado sigue visible en la grilla con
     * su tag, porque desactivar no es borrar y su historial se conserva (criterio 3 de la
     * #41). Los selectores de cliente de las pantallas futuras sí deben ofrecer sólo
     * activos — ver `docs/CONTEXTO-DESARROLLO.md` §4.
     */
    async listar(): Promise<ClienteRespuesta[]> {
        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_Listar', []);

        return filas.map((fila) => this.deFila(fila));
    }

    /**
     * La fila suelta, por el **mismo** procedimiento con `@ClienteID`.
     *
     * El 404 lo decide acá y no el procedimiento: un `THROW` dentro de
     * `sp_Clientes_Listar` rompería el listado, y el que sabe que la lectura era de una
     * sola fila es este método.
     */
    async obtener(id: number): Promise<ClienteRespuesta> {
        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_Listar @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_CLIENTE_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Alta por `sp_Clientes_Insertar` (criterio 6 de la #40).
     *
     * El procedimiento devuelve la fila creada, así que no hace falta una segunda
     * lectura. `FechaRegistro` no viaja: la pone la base.
     */
    async crear(datos: CrearClienteDto): Promise<ClienteRespuesta> {
        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_Insertar @0, @1, @2, @3, @4, @5, @6', [
            datos.tipoCliente,
            datos.identificacion.trim(),
            datos.nombre.trim(),
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null,
            datos.direccion?.trim() || null,
            datos.activo ?? true
        ]);

        return this.deFila(filas[0]);
    }

    /**
     * Edición por `sp_Clientes_Actualizar` (criterio 1 y 6 de la #41).
     *
     * Un PATCH parcial **no pisa** los campos que no viajan: el procedimiento deja como
     * está toda columna cuyo parámetro llegue en NULL. Los tres opcionales distinguen
     * «no vino» (`undefined` → NULL → se conserva) de «vino vacío» (`''` → se limpia),
     * que es la única forma de borrarle el teléfono a un cliente que ya lo tenía.
     *
     * `activo` no está en el DTO: el estado va por `cambiarEstado`.
     */
    async actualizar(id: number, cambios: ActualizarClienteDto): Promise<ClienteRespuesta> {
        const opcional = (valor: string | undefined): string | null => (valor === undefined ? null : valor.trim());

        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_Actualizar @0, @1, @2, @3, @4, @5, @6', [
            id,
            cambios.tipoCliente ?? null,
            cambios.identificacion?.trim() ?? null,
            cambios.nombre?.trim() ?? null,
            opcional(cambios.telefono),
            opcional(cambios.correo),
            opcional(cambios.direccion)
        ]);

        return this.deFila(filas[0]);
    }

    /**
     * Activar o desactivar, por `sp_Clientes_CambiarEstado` (criterios 2 y 6 de la #41).
     *
     * Su propio procedimiento y su propio endpoint. A diferencia de usuarios (#33) y roles
     * (#36) acá **no hay regla de «no sobre uno mismo»**: un cliente no tiene sesión, así
     * que desactivarlo no puede dejar a nadie afuera del sistema.
     *
     * Desactivar no borra: el cliente sigue en la grilla con su tag y su historial (#43)
     * se conserva completo. Lo único que cambia es que las pantallas futuras —citas,
     * recepciones, ventas y facturas— no deben ofrecerlo para operaciones nuevas.
     */
    async cambiarEstado(id: number, activo: boolean): Promise<ClienteRespuesta> {
        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_CambiarEstado @0, @1', [id, activo]);

        return this.deFila(filas[0]);
    }

    /**
     * Borrado físico, por `sp_Clientes_Eliminar` (criterio 4 de la #41).
     *
     * El procedimiento cuenta en las **siete** tablas que referencian a `Clientes` y
     * rechaza el borrado con el literal del criterio más el detalle de qué hay asociado.
     * La alternativa —desactivarlo— la ofrece la pantalla en el mismo diálogo donde da la
     * noticia.
     */
    async eliminar(id: number): Promise<void> {
        await this.ejecutar('EXEC sp_Clientes_Eliminar @0', [id]);
    }

    /* --- Historial del cliente (#43) --- */

    /**
     * Criterio 2 de la #43, por `sp_Clientes_ListarVehiculos`.
     *
     * Marca y modelo llegan **como texto**: en la tabla son `MarcaID` y `ModeloID`, y los
     * `JOIN` los resuelve el procedimiento. Resolverlos acá pediría una consulta por fila.
     *
     * El 404 lo produce el `THROW 50303` del procedimiento, traducido por `ejecutar`.
     */
    async listarVehiculos(id: number): Promise<VehiculoDelCliente[]> {
        const filas: FilaVehiculoDelCliente[] = await this.ejecutar('EXEC sp_Clientes_ListarVehiculos @0', [id]);

        return filas.map((fila) => ({
            id: fila.VehiculoID,
            placa: fila.Placa,
            marca: fila.Marca,
            modelo: fila.Modelo,
            anio: fila.Anio,
            activo: Boolean(fila.Estado)
        }));
    }

    /** Criterio 3 de la #43, por `sp_Clientes_ListarReparaciones`. */
    async listarReparaciones(id: number): Promise<ReparacionDelCliente[]> {
        const filas: FilaReparacionDelCliente[] = await this.ejecutar('EXEC sp_Clientes_ListarReparaciones @0', [id]);

        return filas.map((fila) => ({
            id: fila.OrdenTrabajoID,
            codigo: fila.CodigoOrdenTrabajo,
            fechaApertura: enIso(fila.FechaApertura),
            fechaEstimadaEntrega: enIso(fila.FechaEstimadaEntrega),
            prioridad: fila.Prioridad,
            vehiculoId: fila.VehiculoID,
            placa: fila.Placa,
            marca: fila.Marca,
            modelo: fila.Modelo,
            estado: fila.Estado,
            /*
             * `Number(null)` es 0, así que la conversión se hace **sólo** si el valor vino:
             * el null tiene que sobrevivir hasta la pantalla, que muestra un guion.
             */
            total: fila.Total === null || fila.Total === undefined ? null : Number(fila.Total)
        }));
    }

    /**
     * Criterio 4 de la #43, por `sp_Clientes_ListarFacturasYPagos`.
     *
     * El procedimiento devuelve **una fila con dos columnas JSON** —facturas con sus pagos
     * anidados, y ventas—; este método se queda con la primera. Las ventas las sirve
     * `listarCompras`, que llama al mismo procedimiento porque el criterio 6 nombra
     * exactamente tres y ninguno es de ventas (ver §2.b del documento).
     */
    async listarFacturacion(id: number): Promise<FacturacionDelCliente> {
        const { Facturas } = await this.leerFacturasYPagos(id);

        const facturas: FacturaDelCliente[] = Facturas.map((factura) => ({
            id: factura.FacturaID,
            codigo: factura.CodigoFactura,
            fecha: enIso(factura.FechaHora),
            subtotal: Number(factura.Subtotal),
            impuestos: Number(factura.Impuestos),
            descuentos: Number(factura.Descuentos),
            total: Number(factura.Total),
            saldoPendiente: Number(factura.SaldoPendiente),
            estado: factura.Estado,
            pagos: (factura.Pagos ?? []).map((pago) => ({
                id: pago.PagoFacturaID,
                monto: Number(pago.Monto),
                fecha: enIso(pago.FechaHora),
                numeroReferencia: pago.NumeroReferencia,
                formaPago: pago.FormaPago
            }))
        }));

        return {
            facturas,
            totalAdeudado: facturas.reduce((suma, factura) => suma + factura.saldoPendiente, 0)
        };
    }

    /**
     * La pestaña «Compras» del criterio 1. **En la base son `Ventas`**: la tabla `Compras`
     * es a proveedores y no tiene `ClienteID`, así que no es ésa. Lo que el cliente compró
     * son las ventas — ver §2.b del documento.
     *
     * Sale del mismo procedimiento que la facturación, pero por un endpoint aparte con su
     * propio permiso (`ventas/consultar`): que el dato viaje junto no significa que quien
     * puede ver facturas pueda ver ventas.
     */
    async listarCompras(id: number): Promise<CompraDelCliente[]> {
        const { Ventas } = await this.leerFacturasYPagos(id);

        return Ventas.map((venta) => ({
            id: venta.VentaID,
            codigo: venta.CodigoVenta,
            fecha: enIso(venta.FechaHora),
            subtotal: Number(venta.Subtotal),
            impuestos: Number(venta.Impuestos),
            descuentos: Number(venta.Descuentos),
            total: Number(venta.Total),
            estado: venta.Estado,
            formaPago: venta.FormaPago
        }));
    }

    /**
     * El procedimiento devuelve las dos columnas como **texto JSON**, así que hay que
     * parsearlas. Vienen con `ISNULL(..., '[]')`, así que nunca son NULL: un cliente sin
     * facturas trae un arreglo vacío y no hay dos casos que distinguir.
     */
    private async leerFacturasYPagos(id: number): Promise<{ Facturas: FilaFacturaJson[]; Ventas: FilaVentaJson[] }> {
        const filas: { Facturas: string; Ventas: string }[] = await this.ejecutar('EXEC sp_Clientes_ListarFacturasYPagos @0', [id]);

        return {
            Facturas: JSON.parse(filas[0]?.Facturas ?? '[]') as FilaFacturaJson[],
            Ventas: JSON.parse(filas[0]?.Ventas ?? '[]') as FilaVentaJson[]
        };
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde. Las
     * validaciones también están en el DTO, pero el SP es la última palabra: si dos altas
     * simultáneas pasan el chequeo previo, acá se convierte en un 409 y no en un 500.
     */
    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            if (numero === 50301) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50302) {
                throw new ConflictException(MENSAJE_IDENTIFICACION_REPETIDA);
            }

            if (numero === 50303) {
                throw new NotFoundException(MENSAJE_CLIENTE_INEXISTENTE);
            }

            if (numero === 50304) {
                throw new BadRequestException(message ?? MENSAJE_TIPO_INVALIDO);
            }

            /*
             * Criterio 4 de la #41: el mensaje del SP ya trae **qué** hay asociado —lo
             * cuenta para decidir el rechazo—, así que se pasa tal cual, igual que hace
             * `RolesService` con el 50104. Reescribirlo acá obligaría a repetir las siete
             * consultas que el procedimiento ya hizo.
             */
            if (numero === 50305) {
                throw new BadRequestException(message ?? MENSAJE_CLIENTE_CON_INFORMACION);
            }

            throw error;
        }
    }
}
