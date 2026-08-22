import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ActualizarProveedorDto, CambiarEstadoProveedorDto, CrearProveedorDto } from './dto/proveedor.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import {
    ACCION_ALTA,
    ACCION_CAMBIO_ESTADO,
    ACCION_MODIFICACION,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_IDENTIFICACION_REPETIDA,
    MENSAJE_PROVEEDOR_INEXISTENTE,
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
    tipoIdentificacion: string | null;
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

interface FilaProveedor {
    ProveedorID: number;
    TipoIdentificacion: string | null;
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
            datos.tipoIdentificacion?.trim() || null,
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
            datos.tipoIdentificacion?.trim() || null,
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

    private deFila(fila: FilaProveedor): ProveedorRespuesta {
        return {
            id: fila.ProveedorID,
            /* §11.2: las claves nulas no vienen del `FOR JSON`, pero el contrato promete `null`. */
            tipoIdentificacion: fila.TipoIdentificacion ?? null,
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

        return error;
    }
}
