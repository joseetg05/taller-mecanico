import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarProveedorDto, CambiarEstadoProveedorDto, CrearProveedorDto } from './dto/proveedor.dto';
import { ActualizarPrecioCompraDto, AsignarProductoDto, ContactoProveedorDto } from './dto/asociacion.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ALTA,
    ACCION_CONTACTO_ALTA,
    ACCION_CONTACTO_BAJA,
    ACCION_CONTACTO_MODIFICACION,
    ACCION_PRECIO_ACTUALIZADO,
    ACCION_PRODUCTO_ASOCIADO,
    ACCION_PRODUCTO_DESASOCIADO,
    MENSAJE_ASOCIACION_INEXISTENTE,
    MENSAJE_CONTACTO_INEXISTENTE,
    MENSAJE_CONTACTO_SIN_NOMBRE,
    MENSAJE_PRECIO_NEGATIVO,
    MENSAJE_PRODUCTO_INEXISTENTE,
    MENSAJE_PRODUCTO_YA_ASOCIADO,
    ACCION_CAMBIO_ESTADO,
    ACCION_MODIFICACION,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_IDENTIFICACION_REPETIDA,
    MENSAJE_PROVEEDOR_INEXISTENTE,
    MENSAJE_TIPO_IDENTIFICACION_INEXISTENTE,
    MODULO_BITACORA
} from './mensajes';

/**
 * Un proveedor (#94, criterio 1).
 *
 * **El contacto principal viaja acá y no en una llamada aparte**: el criterio 1 lo pide como un dato
 * del proveedor, y `ContactosProveedor` existe en la base para guardarlo. Es nulo mientras no se haya
 * cargado ninguno; eso no es un error.
 */
export interface ProveedorRespuesta {
    id: number;
    tipoIdentificacionId: number;
    identificacion: string;
    razonSocial: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    condicionesPago: string | null;
    activo: boolean;
    /** Criterio 5: la pantalla explica por qué sólo se puede desactivar. Hoy siempre `false` (#97). */
    tieneCompras: boolean;
    compras: number;
    contactoPrincipalId: number | null;
    contactoPrincipal: string | null;
    contactoPrincipalCargo: string | null;
    contactoPrincipalTelefono: string | null;
    contactoPrincipalCorreo: string | null;
    contactos: number;
}

/** Un producto suministrado por el proveedor (#95, criterio 1). */
export interface ProductoDelProveedor {
    productoId: number;
    proveedorId: number;
    precioCompra: number;
    producto: string;
    codigoInterno: string;
    precioVenta: number;
    activo: boolean;
}

/**
 * Un contacto del proveedor (#95, criterio 2).
 *
 * `esPrincipal` es **derivado, no almacenado**: la tabla no tiene la columna, así que el principal es
 * el de menor id — el primero que se cargó.
 */
export interface ContactoDelProveedor {
    id: number;
    proveedorId: number;
    nombre: string;
    cargo: string | null;
    telefono: string | null;
    correo: string | null;
    esPrincipal: boolean;
}

interface FilaProductoProveedor {
    ProductoID: number;
    ProveedorID: number;
    PrecioCompra: number | string;
    Producto: string;
    CodigoInterno: string;
    PrecioVenta: number | string;
    Activo: boolean;
}

interface FilaContacto {
    ContactoProveedorID: number;
    ProveedorID: number;
    Nombre: string;
    Cargo: string | null;
    Telefono: string | null;
    Correo: string | null;
    EsPrincipal: boolean;
}

/** Una compra del proveedor (#96, criterio 1). */
export interface CompraDelProveedor {
    id: number;
    codigo: string;
    numeroFacturaProveedor: string | null;
    fecha: string | null;
    subtotal: number;
    impuestos: number;
    descuentos: number;
    total: number;
    saldoPendiente: number;
    estadoId: number | null;
    estado: string | null;
    /**
     * **Contexto, no veredicto.** No hay con qué decir si la compra venció —ver el encabezado del #96
     * en `proveedores.sql`—, así que se entrega la antigüedad y la pantalla no afirma nada.
     */
    diasDesdeLaCompra: number;
}

export interface PaginaDeCompras {
    total: number;
    pagina: number;
    tamanioPagina: number;
    compras: CompraDelProveedor[];
}

/** El saldo del proveedor (#96, criterio 2). **El total lo suma la base**, no el front. */
export interface SaldosDelProveedor {
    totalAdeudado: number;
    comprasConSaldo: number;
    /** Texto libre, **sin interpretar**: se muestra para que decida quien mira, no para calcular. */
    condicionesPago: string | null;
    detalle: CompraDelProveedor[];
}

export interface FiltrosDeCompras {
    estadoCompraId?: number;
    desde?: string;
    hasta?: string;
    soloConSaldo?: boolean;
    pagina?: number;
    tamanioPagina?: number;
}

interface FilaCompra {
    CompraID: number;
    CodigoCompra: string;
    NumFacturaProveedor: string | null;
    Fecha: string | null;
    Subtotal?: number | string;
    Impuestos?: number | string;
    Descuentos?: number | string;
    Total: number | string;
    SaldoPendiente: number | string;
    EstadoCompraID?: number | null;
    Estado: string | null;
    DiasDesdeLaCompra: number;
}

interface FilaProveedor {
    ProveedorID: number;
    TipoIdentificacionID: number;
    Identificacion: string;
    RazonSocial: string;
    Telefono: string | null;
    Correo: string | null;
    Direccion: string | null;
    CondicionesPago: string | null;
    Estado: boolean;
    TieneCompras: boolean;
    Compras: number;
    ContactoPrincipalID: number | null;
    ContactoPrincipal: string | null;
    ContactoPrincipalCargo: string | null;
    ContactoPrincipalTelefono: string | null;
    ContactoPrincipalCorreo: string | null;
    Contactos: number;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Proveedores (#94).
 *
 * **No hay `DELETE`**, igual que en bodegas (#86): el criterio 6 no nombra un `_Eliminar`, el proyecto
 * desactiva en vez de borrar, y borrar un proveedor con compras rompería la trazabilidad. La lista
 * devuelve `tieneCompras` para que la pantalla lo explique en vez de ofrecer un botón que va a fallar.
 */
@Injectable()
export class ProveedoresService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    async listar(soloActivos = false): Promise<ProveedorRespuesta[]> {
        const filas: FilaProveedor[] = await this.ejecutar('EXEC sp_Proveedores_Listar @0, @1', [null, soloActivos ? 1 : 0]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<ProveedorRespuesta> {
        const filas: FilaProveedor[] = await this.ejecutar('EXEC sp_Proveedores_Listar @0, @1', [id, 0]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_PROVEEDOR_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * Criterio 3, **antes** de que el usuario termine de llenar el formulario.
     *
     * No reemplaza la validación del procedimiento: es una comodidad de la pantalla. La que manda es
     * la del `sp`, porque un `curl` no pasa por acá.
     */
    async validarIdentificacion(identificacion: string, proveedorId?: number): Promise<{ disponible: boolean }> {
        const filas: { Disponible: boolean }[] = await this.ejecutar('EXEC sp_Proveedores_ValidarIdentificacion @0, @1', [
            identificacion,
            proveedorId ?? null
        ]);

        return { disponible: Boolean(filas[0]?.Disponible) };
    }

    async crear(datos: CrearProveedorDto, usuarioId: number, direccionIp: string | null): Promise<ProveedorRespuesta> {
        const filas: FilaProveedor[] = await this.ejecutar('EXEC sp_Proveedores_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11', [
            datos.identificacion.trim(),
            datos.razonSocial.trim(),
            datos.tipoIdentificacionId,
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null,
            datos.direccion?.trim() || null,
            datos.condicionesPago?.trim() || null,
            1,
            datos.contactoNombre?.trim() || null,
            datos.contactoCargo?.trim() || null,
            datos.contactoTelefono?.trim() || null,
            datos.contactoCorreo?.trim() || null
        ]);

        const proveedor = this.deFila(filas[0]);

        /*
         * **Best-effort** (§7.4): el alta de un proveedor deja su propia fila en `Proveedores`, con
         * todos sus datos. Perder este registro no deja el hecho huérfano, así que no vale la pena que
         * un fallo de la bitácora tumbe el alta.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Proveedores',
            registroAfectadoId: proveedor.id,
            valoresNuevos: JSON.stringify({ identificacion: proveedor.identificacion, razonSocial: proveedor.razonSocial }),
            descripcion: `${ACCION_ALTA}: ${proveedor.razonSocial} (${proveedor.identificacion}).`.slice(0, 300)
        });

        return proveedor;
    }

    async actualizar(id: number, datos: ActualizarProveedorDto, usuarioId: number, direccionIp: string | null): Promise<ProveedorRespuesta> {
        const antes = await this.obtener(id);

        const filas: FilaProveedor[] = await this.ejecutar('EXEC sp_Proveedores_Actualizar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11', [
            id,
            datos.identificacion.trim(),
            datos.razonSocial.trim(),
            datos.tipoIdentificacionId,
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null,
            datos.direccion?.trim() || null,
            datos.condicionesPago?.trim() || null,
            datos.contactoNombre?.trim() || null,
            datos.contactoCargo?.trim() || null,
            datos.contactoTelefono?.trim() || null,
            datos.contactoCorreo?.trim() || null
        ]);

        const proveedor = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_MODIFICACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Proveedores',
            registroAfectadoId: proveedor.id,
            valoresAnteriores: JSON.stringify({ identificacion: antes.identificacion, razonSocial: antes.razonSocial, contacto: antes.contactoPrincipal }),
            valoresNuevos: JSON.stringify({ identificacion: proveedor.identificacion, razonSocial: proveedor.razonSocial, contacto: proveedor.contactoPrincipal }),
            descripcion: `${ACCION_MODIFICACION}: ${proveedor.razonSocial} (${proveedor.identificacion}).`.slice(0, 300)
        });

        return proveedor;
    }

    /**
     * Criterio 4 — **desactivar conserva el historial**.
     *
     * No se valida que no tenga compras: un proveedor con compras es justamente el que hay que poder
     * desactivar cuando se deja de trabajar con él. Lo que el criterio 5 impide es **eliminarlo**, y el
     * borrado no existe.
     */
    async cambiarEstado(id: number, datos: CambiarEstadoProveedorDto, usuarioId: number, direccionIp: string | null): Promise<ProveedorRespuesta> {
        const filas: FilaProveedor[] = await this.ejecutar('EXEC sp_Proveedores_CambiarEstado @0, @1', [id, datos.activo ? 1 : 0]);

        const proveedor = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CAMBIO_ESTADO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Proveedores',
            registroAfectadoId: proveedor.id,
            valoresNuevos: JSON.stringify({ activo: proveedor.activo }),
            descripcion: `${ACCION_CAMBIO_ESTADO}: ${proveedor.razonSocial} -> ${proveedor.activo ? 'activo' : 'inactivo'}.`.slice(0, 300)
        });

        return proveedor;
    }

    /* ----------------------------------------------------------------
       #95 — Productos suministrados
       ---------------------------------------------------------------- */

    async listarProductos(proveedorId: number): Promise<ProductoDelProveedor[]> {
        const filas: FilaProductoProveedor[] = await this.ejecutar('EXEC sp_ProductosXProveedores_ListarPorProveedor @0', [proveedorId]);

        return filas.map((fila) => this.deFilaProducto(fila));
    }

    /** Criterio 1. **Rechaza el duplicado** (criterio 3); corregir el precio es `actualizarPrecio`. */
    async asignarProducto(proveedorId: number, datos: AsignarProductoDto, usuarioId: number, direccionIp: string | null): Promise<ProductoDelProveedor[]> {
        const filas: FilaProductoProveedor[] = await this.ejecutar('EXEC sp_ProductosXProveedores_Asignar @0, @1, @2', [
            proveedorId,
            datos.productoId,
            datos.precioCompra
        ]);

        await this.auditar(usuarioId, direccionIp, ACCION_PRODUCTO_ASOCIADO, 'ProductosXProveedores', proveedorId, {
            productoId: datos.productoId,
            precioCompra: datos.precioCompra
        });

        return filas.map((fila) => this.deFilaProducto(fila));
    }

    async actualizarPrecio(
        proveedorId: number,
        productoId: number,
        datos: ActualizarPrecioCompraDto,
        usuarioId: number,
        direccionIp: string | null
    ): Promise<ProductoDelProveedor[]> {
        const filas: FilaProductoProveedor[] = await this.ejecutar('EXEC sp_ProductosXProveedores_ActualizarPrecio @0, @1, @2', [
            proveedorId,
            productoId,
            datos.precioCompra
        ]);

        await this.auditar(usuarioId, direccionIp, ACCION_PRECIO_ACTUALIZADO, 'ProductosXProveedores', proveedorId, {
            productoId,
            precioCompra: datos.precioCompra
        });

        return filas.map((fila) => this.deFilaProducto(fila));
    }

    /** Criterio 5. **Las dos claves**: la tabla no tiene id propio (como el `_Eliminar` del #83). */
    async eliminarProducto(proveedorId: number, productoId: number, usuarioId: number, direccionIp: string | null): Promise<ProductoDelProveedor[]> {
        const filas: FilaProductoProveedor[] = await this.ejecutar('EXEC sp_ProductosXProveedores_Eliminar @0, @1', [proveedorId, productoId]);

        await this.auditar(usuarioId, direccionIp, ACCION_PRODUCTO_DESASOCIADO, 'ProductosXProveedores', proveedorId, { productoId });

        return filas.map((fila) => this.deFilaProducto(fila));
    }

    /* ----------------------------------------------------------------
       #95 — Contactos
       ---------------------------------------------------------------- */

    async listarContactos(proveedorId: number): Promise<ContactoDelProveedor[]> {
        const filas: FilaContacto[] = await this.ejecutar('EXEC sp_ContactosProveedor_ListarPorProveedor @0', [proveedorId]);

        return filas.map((fila) => this.deFilaContacto(fila));
    }

    async agregarContacto(proveedorId: number, datos: ContactoProveedorDto, usuarioId: number, direccionIp: string | null): Promise<ContactoDelProveedor[]> {
        const filas: FilaContacto[] = await this.ejecutar('EXEC sp_ContactosProveedor_Insertar @0, @1, @2, @3, @4', [
            proveedorId,
            datos.nombre.trim(),
            datos.cargo?.trim() || null,
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null
        ]);

        await this.auditar(usuarioId, direccionIp, ACCION_CONTACTO_ALTA, 'ContactosProveedor', proveedorId, { nombre: datos.nombre.trim() });

        return filas.map((fila) => this.deFilaContacto(fila));
    }

    async actualizarContacto(contactoId: number, datos: ContactoProveedorDto, usuarioId: number, direccionIp: string | null): Promise<ContactoDelProveedor[]> {
        const filas: FilaContacto[] = await this.ejecutar('EXEC sp_ContactosProveedor_Actualizar @0, @1, @2, @3, @4', [
            contactoId,
            datos.nombre.trim(),
            datos.cargo?.trim() || null,
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null
        ]);

        await this.auditar(usuarioId, direccionIp, ACCION_CONTACTO_MODIFICACION, 'ContactosProveedor', contactoId, { nombre: datos.nombre.trim() });

        return filas.map((fila) => this.deFilaContacto(fila));
    }

    /**
     * Criterio 5 — **borra de verdad**, y no queda otra: `ContactosProveedor` no tiene columna
     * `Estado`, así que no se puede desactivar. Por eso la pantalla confirma antes.
     */
    async eliminarContacto(contactoId: number, usuarioId: number, direccionIp: string | null): Promise<ContactoDelProveedor[]> {
        const filas: FilaContacto[] = await this.ejecutar('EXEC sp_ContactosProveedor_Eliminar @0', [contactoId]);

        await this.auditar(usuarioId, direccionIp, ACCION_CONTACTO_BAJA, 'ContactosProveedor', contactoId, {});

        return filas.map((fila) => this.deFilaContacto(fila));
    }

    /* ----------------------------------------------------------------
       #96 — Compras y saldos
       ---------------------------------------------------------------- */

    /**
     * Las compras del proveedor, paginadas en SQL (#96, criterios 1 y 3).
     *
     * Vienen **de la más vieja a la más nueva**: es lo que se paga antes. El criterio 4 —destacar la
     * vencida— **no se puede cumplir** con el esquema de hoy; ver el encabezado del #96 en
     * `sql/procedimientos/proveedores.sql`.
     */
    async listarCompras(proveedorId: number, filtros: FiltrosDeCompras = {}): Promise<PaginaDeCompras> {
        const filas: { Total: number; Pagina: number; TamanioPagina: number; Compras: string }[] = await this.ejecutar(
            'EXEC sp_Proveedores_ListarCompras @0, @1, @2, @3, @4, @5, @6',
            [
                proveedorId,
                filtros.estadoCompraId ?? null,
                /* Días del taller tal cual: el `AT TIME ZONE` del borde lo hace el procedimiento. */
                filtros.desde ?? null,
                filtros.hasta ?? null,
                filtros.soloConSaldo ? 1 : 0,
                filtros.pagina ?? 1,
                filtros.tamanioPagina ?? 25
            ]
        );

        const fila = filas[0];

        return {
            total: Number(fila.Total),
            pagina: Number(fila.Pagina),
            tamanioPagina: Number(fila.TamanioPagina),
            compras: (JSON.parse(fila.Compras) as FilaCompra[]).map((compra) => this.deFilaCompra(compra))
        };
    }

    async obtenerSaldos(proveedorId: number): Promise<SaldosDelProveedor> {
        const filas: {
            TotalAdeudado: number | string;
            ComprasConSaldo: number;
            CondicionesPago: string | null;
            Detalle: string;
        }[] = await this.ejecutar('EXEC sp_Proveedores_ObtenerSaldos @0', [proveedorId]);

        const fila = filas[0];

        return {
            totalAdeudado: Number(fila.TotalAdeudado),
            comprasConSaldo: Number(fila.ComprasConSaldo),
            condicionesPago: fila.CondicionesPago ?? null,
            detalle: (JSON.parse(fila.Detalle) as FilaCompra[]).map((compra) => this.deFilaCompra(compra))
        };
    }

    private deFilaCompra(fila: FilaCompra): CompraDelProveedor {
        return {
            id: fila.CompraID,
            codigo: fila.CodigoCompra,
            /* §11.2: dentro de `FOR JSON PATH` las claves nulas no aparecen. */
            numeroFacturaProveedor: fila.NumFacturaProveedor ?? null,
            /*
             * §11.3: dentro de `FOR JSON PATH` la fecha viaja **sin zona** y `new Date` la leería como
             * hora local, corriéndola seis horas. `enIsoUtc` le pone la `Z`.
             */
            fecha: enIsoUtc(fila.Fecha),
            subtotal: Number(fila.Subtotal ?? 0),
            impuestos: Number(fila.Impuestos ?? 0),
            descuentos: Number(fila.Descuentos ?? 0),
            total: Number(fila.Total),
            saldoPendiente: Number(fila.SaldoPendiente),
            estadoId: fila.EstadoCompraID ?? null,
            estado: fila.Estado ?? null,
            diasDesdeLaCompra: Number(fila.DiasDesdeLaCompra)
        };
    }

    /** Best-effort (T4): las dos tablas guardan el hecho; la bitácora sólo lo acompaña. */
    private async auditar(
        usuarioId: number,
        direccionIp: string | null,
        accion: string,
        tabla: string,
        registroId: number,
        detalle: Record<string, unknown>
    ): Promise<void> {
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion,
            tipoOperacion: 'UPDATE',
            tablaAfectada: tabla,
            registroAfectadoId: registroId,
            valoresNuevos: JSON.stringify(detalle),
            descripcion: `${accion}: ${JSON.stringify(detalle)}`.slice(0, 300)
        });
    }

    private deFilaProducto(fila: FilaProductoProveedor): ProductoDelProveedor {
        return {
            productoId: fila.ProductoID,
            proveedorId: fila.ProveedorID,
            precioCompra: Number(fila.PrecioCompra),
            producto: fila.Producto,
            codigoInterno: fila.CodigoInterno,
            precioVenta: Number(fila.PrecioVenta),
            activo: Boolean(fila.Activo)
        };
    }

    private deFilaContacto(fila: FilaContacto): ContactoDelProveedor {
        return {
            id: fila.ContactoProveedorID,
            proveedorId: fila.ProveedorID,
            nombre: fila.Nombre,
            cargo: fila.Cargo ?? null,
            telefono: fila.Telefono ?? null,
            correo: fila.Correo ?? null,
            esPrincipal: Boolean(fila.EsPrincipal)
        };
    }

    private deFila(fila: FilaProveedor): ProveedorRespuesta {
        return {
            id: fila.ProveedorID,
            tipoIdentificacionId: fila.TipoIdentificacionID,
            identificacion: fila.Identificacion,
            razonSocial: fila.RazonSocial,
            telefono: fila.Telefono ?? null,
            correo: fila.Correo ?? null,
            direccion: fila.Direccion ?? null,
            condicionesPago: fila.CondicionesPago ?? null,
            activo: Boolean(fila.Estado),
            tieneCompras: Boolean(fila.TieneCompras),
            compras: Number(fila.Compras ?? 0),
            contactoPrincipalId: fila.ContactoPrincipalID ?? null,
            contactoPrincipal: fila.ContactoPrincipal ?? null,
            contactoPrincipalCargo: fila.ContactoPrincipalCargo ?? null,
            contactoPrincipalTelefono: fila.ContactoPrincipalTelefono ?? null,
            contactoPrincipalCorreo: fila.ContactoPrincipalCorreo ?? null,
            contactos: Number(fila.Contactos ?? 0)
        };
    }

    private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `516xx` del módulo (§4.3 de la guía). */
    private traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        /* **400**: falta un dato y hay que escribirlo. */
        if (numero === 51601) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /* **409**: la identificación puede estar bien escrita; lo que pasa es que ya existe (§4.3). */
        if (numero === 51602) {
            return new ConflictException(message ?? MENSAJE_IDENTIFICACION_REPETIDA);
        }

        if (numero === 51603) {
            return new NotFoundException(message ?? MENSAJE_PROVEEDOR_INEXISTENTE);
        }

        /* #198. **400**: el id de tipo de identificación no existe en el catálogo. */
        if (numero === 51615) {
            return new BadRequestException(message ?? MENSAJE_TIPO_IDENTIFICACION_INEXISTENTE);
        }

        /* #95. **409**: el producto está bien; lo que pasa es que ya está asociado (§4.3). */
        if (numero === 51611) {
            return new ConflictException(message ?? MENSAJE_PRODUCTO_YA_ASOCIADO);
        }

        if (numero === 51612) {
            return new NotFoundException(message ?? MENSAJE_ASOCIACION_INEXISTENTE);
        }

        if (numero === 51613) {
            return new NotFoundException(message ?? MENSAJE_PRODUCTO_INEXISTENTE);
        }

        /* **400**: el dato está mal y hay que corregirlo. */
        if (numero === 51614) {
            return new BadRequestException(message ?? MENSAJE_PRECIO_NEGATIVO);
        }

        if (numero === 51621) {
            return new BadRequestException(message ?? MENSAJE_CONTACTO_SIN_NOMBRE);
        }

        if (numero === 51622) {
            return new NotFoundException(message ?? MENSAJE_CONTACTO_INEXISTENTE);
        }

        return error;
    }
}
