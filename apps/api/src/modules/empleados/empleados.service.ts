import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CrearEmpleadoDto } from './dto/crear-empleado.dto';
import { ActualizarEmpleadoDto, CambiarEstadoLaboralDto } from './dto/actualizar-empleado.dto';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { enIsoUtc } from '../../common/fechas';
import {
    ACCION_ACTUALIZACION,
    ACCION_ALTA,
    ACCION_CAMBIO_ESTADO_LABORAL,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_EMPLEADO_INEXISTENTE,
    MENSAJE_FECHA_CONTRATACION_FUTURA,
    MENSAJE_IDENTIFICACION_REPETIDA,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_PUESTO_INEXISTENTE,
    MENSAJE_TELEFONO_O_CORREO_REQUERIDO,
    MENSAJE_TIPO_IDENTIFICACION_INEXISTENTE,
    MENSAJE_USUARIO_INEXISTENTE,
    MENSAJE_USUARIO_YA_VINCULADO,
    MODULO_BITACORA
} from './mensajes';

/**
 * Un empleado tal como lo devuelve la API.
 *
 * **`usuarioId` y `nombreUsuario` no son columnas de `Empleados`**: el vínculo vive en
 * `Usuarios.EmpleadoID` y el procedimiento los resuelve. Ver §2.a del #73.
 */
export interface EmpleadoRespuesta {
    id: number;
    identificacion: string;
    tipoIdentificacionId: number;
    nombre: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    fechaContratacion: string;
    puestoEmpleadoId: number;
    puesto: string;
    activo: boolean;
    usuarioId: number | null;
    nombreUsuario: string | null;
}

/**
 * El resultado del cambio de estado laboral (#74, criterios 2 y 4).
 *
 * `tieneUsuarioActivo` es **la señal del criterio 4**: la pantalla pregunta si además hay que desactivar
 * el acceso, y si el usuario acepta llama al endpoint del #33. Este módulo **no toca `Usuarios`**.
 */
export interface CambioDeEstadoLaboral {
    empleado: EmpleadoRespuesta;
    tieneUsuarioActivo: boolean;
    usuarioId: number | null;
    nombreUsuario: string | null;
}

/** El catálogo de puestos (`PuestosEmpleados`, alineado con el esquema oficial del hosting). */
export interface PuestoDeEmpleado {
    id: number;
    nombre: string;
}

interface FilaEmpleado {
    EmpleadoID: number;
    Identificacion: string;
    TipoIdentificacionID: number;
    Nombre: string;
    Telefono: string | null;
    Correo: string | null;
    Direccion: string | null;
    FechaContratacion: Date;
    PuestoEmpleadoID: number;
    Puesto: string;
    EstadoLaboral: boolean;
    UsuarioID: number | null;
    NombreUsuario: string | null;
}

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Empleados (#73, #74 y #75).
 *
 * **Todo pasa por `sql/procedimientos/empleados.sql`** (criterio 6). Antes de este tiquete el módulo
 * leía por `repository.find()`; se migró junto con el alta para no dejar dos caminos a la misma tabla.
 */
@Injectable()
export class EmpleadosService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService
    ) {}

    private deFila(fila: FilaEmpleado): EmpleadoRespuesta {
        return {
            id: fila.EmpleadoID,
            identificacion: fila.Identificacion,
            tipoIdentificacionId: fila.TipoIdentificacionID,
            nombre: fila.Nombre,
            telefono: fila.Telefono ?? null,
            correo: fila.Correo ?? null,
            direccion: fila.Direccion ?? null,
            /* Toda fecha que sale de la base pasa por `enIsoUtc` (§11.3 de la guía). NOT NULL en la
               columna real: el `as string` sólo refleja lo que la base ya garantiza. */
            fechaContratacion: enIsoUtc(fila.FechaContratacion) as string,
            puestoEmpleadoId: fila.PuestoEmpleadoID,
            puesto: fila.Puesto,
            activo: Boolean(fila.EstadoLaboral),
            usuarioId: fila.UsuarioID ?? null,
            nombreUsuario: fila.NombreUsuario ?? null
        };
    }

    async listar(): Promise<EmpleadoRespuesta[]> {
        const filas: FilaEmpleado[] = await this.ejecutar('EXEC sp_Empleados_Listar @0', [null]);

        return filas.map((fila) => this.deFila(fila));
    }

    async obtener(id: number): Promise<EmpleadoRespuesta> {
        const filas: FilaEmpleado[] = await this.ejecutar('EXEC sp_Empleados_Obtener @0', [id]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_EMPLEADO_INEXISTENTE);
        }

        return this.deFila(filas[0]);
    }

    /**
     * El catálogo de puestos, alineado con el esquema oficial del hosting (`PuestosEmpleados`).
     *
     * Ya no son valores «ya usados» de texto libre (§2.d del #73, superado): es un catálogo real con
     * FK, así que los ids **salen de acá** (§11.5 de la guía), no de una lista hardcodeada en el front.
     */
    async listarPuestos(): Promise<PuestoDeEmpleado[]> {
        const filas: { PuestoEmpleadoID: number; Nombre: string }[] = await this.ejecutar('EXEC sp_Empleados_ListarPuestos', []);

        return filas.map((fila) => ({ id: fila.PuestoEmpleadoID, nombre: fila.Nombre }));
    }

    /**
     * Alta (#73, criterios 1 a 6).
     *
     * **El vínculo con el usuario lo escribe el procedimiento en `Usuarios`, en la misma transacción**
     * (§2.a): un empleado creado con su usuario a medias obligaría a corregirlo desde otra pantalla, y
     * nadie se acordaría.
     */
    async crear(datos: CrearEmpleadoDto, usuarioId: number, direccionIp: string | null): Promise<EmpleadoRespuesta> {
        const filas: FilaEmpleado[] = await this.ejecutar('EXEC sp_Empleados_Insertar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9', [
            datos.identificacion.trim(),
            datos.nombre.trim(),
            datos.puestoEmpleadoId,
            datos.tipoIdentificacionId,
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null,
            datos.direccion?.trim() || null,
            datos.fechaContratacion,
            datos.activo === undefined ? 1 : datos.activo ? 1 : 0,
            datos.usuarioId ?? null
        ]);

        const creado = this.deFila(filas[0]);

        /* Best-effort: el empleado tiene su fila, así que el dato no vive sólo en la bitácora (§7.4). */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ALTA,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'Empleados',
            registroAfectadoId: creado.id,
            valoresNuevos: JSON.stringify({
                identificacion: creado.identificacion,
                nombre: creado.nombre,
                puesto: creado.puesto,
                usuarioVinculado: creado.nombreUsuario
            }),
            descripcion: `Empleado ${creado.nombre} (${creado.identificacion}) creado.`
        });

        return creado;
    }

    /**
     * Edición (#74, criterios 1, 5 y 6).
     *
     * **Parcial**: lo que no viaja no se toca. Y como en el procedimiento `NULL` ya significa «no vino»,
     * **borrar un opcional viaja como un interruptor aparte** —el patrón del #45 con el año y el
     * kilometraje del vehículo—. La pantalla manda cadena vacía y un cliente de API manda `null`; los
     * dos significan lo mismo y se traducen acá.
     */
    async actualizar(id: number, cambios: ActualizarEmpleadoDto, usuarioId: number, direccionIp: string | null): Promise<EmpleadoRespuesta> {
        const anterior = await this.obtener(id);

        /** `null` o `''` = borrar. `undefined` = no vino. */
        const limpia = (valor: string | null | undefined): boolean => valor === null || valor === '';
        const valor = (texto: string | null | undefined): string | null => (typeof texto === 'string' && texto.trim() !== '' ? texto.trim() : null);

        const filas: FilaEmpleado[] = await this.ejecutar('EXEC sp_Empleados_Actualizar @0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11', [
            id,
            valor(cambios.identificacion),
            valor(cambios.nombre),
            cambios.puestoEmpleadoId ?? null,
            cambios.tipoIdentificacionId ?? null,
            valor(cambios.telefono),
            valor(cambios.correo),
            valor(cambios.direccion),
            cambios.fechaContratacion ?? null,
            limpia(cambios.telefono) ? 1 : 0,
            limpia(cambios.correo) ? 1 : 0,
            limpia(cambios.direccion) ? 1 : 0
        ]);

        const actualizado = this.deFila(filas[0]);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_ACTUALIZACION,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Empleados',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ identificacion: anterior.identificacion, nombre: anterior.nombre, puesto: anterior.puesto }),
            valoresNuevos: JSON.stringify({
                identificacion: actualizado.identificacion,
                nombre: actualizado.nombre,
                puesto: actualizado.puesto
            }),
            descripcion: `Empleado ${actualizado.nombre} modificado.`
        });

        return actualizado;
    }

    /**
     * Estado laboral (#74, criterios 2, 4 y 6).
     *
     * **Endpoint aparte del `PATCH` general**, como en usuarios, roles, clientes y vehículos: el estado
     * tiene un solo camino. El DTO general no declara el campo, así que mandarlo por ahí da 400.
     *
     * Devuelve la señal del criterio 4 y **no toca `Usuarios`**: desactivar el acceso es una segunda
     * llamada al endpoint del #33, que ya tiene la regla de que nadie puede desactivarse a sí mismo.
     * Copiarla acá la dejaría desincronizada.
     *
     * §2.a: dos estados, no tres. La columna es `bit` y el sistema **no promete** «Suspendido».
     */
    async cambiarEstadoLaboral(id: number, datos: CambiarEstadoLaboralDto, usuarioId: number, direccionIp: string | null): Promise<CambioDeEstadoLaboral> {
        const anterior = await this.obtener(id);

        const motivo = datos.motivo?.trim() || null;

        /*
         * **El motivo es obligatorio al desactivar** (decisión de la ronda de dudas sobre el #74).
         *
         * `EstadoLaboral` es un `bit`, así que «Inactivo» y «Suspendido» se guardan igual: la única
         * forma de distinguirlos después es este texto en la bitácora. Reactivar no lo pide —volver al
         * trabajo no necesita explicación—.
         */
        if (!datos.activo && !motivo) {
            throw new BadRequestException(MENSAJE_MOTIVO_REQUERIDO);
        }

        const filas: { EmpleadoID: number; EstadoLaboral: boolean; UsuarioID: number | null; NombreUsuario: string | null; TieneUsuarioActivo: boolean }[] =
            await this.ejecutar('EXEC sp_Empleados_CambiarEstadoLaboral @0, @1', [id, datos.activo ? 1 : 0]);

        const fila = filas[0];
        const empleado = await this.obtener(id);

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_CAMBIO_ESTADO_LABORAL,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Empleados',
            registroAfectadoId: id,
            valoresAnteriores: JSON.stringify({ activo: anterior.activo }),
            /*
             * La situación y el motivo van **acá y sólo acá**: la columna es un `bit` y no los guarda.
             * Es lo que permite separar después a quien se fue de quien está suspendido.
             */
            valoresNuevos: JSON.stringify({
                activo: empleado.activo,
                situacion: empleado.activo ? 'Activo' : datos.situacion ?? 'Inactivo',
                motivo
            }),
            descripcion: empleado.activo
                ? `Empleado ${empleado.nombre}: estado laboral Activo.`
                : `Empleado ${empleado.nombre}: ${datos.situacion ?? 'Inactivo'}. Motivo: ${motivo}`
        });

        return {
            empleado,
            tieneUsuarioActivo: Boolean(fila?.TieneUsuarioActivo),
            usuarioId: fila?.UsuarioID ?? null,
            nombreUsuario: fila?.NombreUsuario ?? null
        };
    }

    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `THROW` del rango `511xx` (§4.3 de la guía). */
    protected traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 51101) {
            return new BadRequestException(message ?? MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        /*
         * **409 y no 400**: el dato puede estar perfectamente bien escrito; lo que pasa es que ya
         * existe. «Arreglá el dato» es 400; «no en este momento / ya está» es 409 (§4.3 de la guía), y
         * es lo mismo que hizo el #40 con la identificación del cliente.
         */
        if (numero === 51102) {
            return new ConflictException(message ?? MENSAJE_IDENTIFICACION_REPETIDA);
        }

        if (numero === 51103) {
            return new NotFoundException(message ?? MENSAJE_USUARIO_INEXISTENTE);
        }

        if (numero === 51105) {
            return new NotFoundException(message ?? MENSAJE_EMPLEADO_INEXISTENTE);
        }

        if (numero === 51104) {
            return new ConflictException(message ?? MENSAJE_USUARIO_YA_VINCULADO);
        }

        if (numero === 51106) {
            return new BadRequestException(message ?? MENSAJE_PUESTO_INEXISTENTE);
        }

        if (numero === 51107) {
            return new BadRequestException(message ?? MENSAJE_FECHA_CONTRATACION_FUTURA);
        }

        if (numero === 51108) {
            return new BadRequestException(message ?? MENSAJE_TIPO_IDENTIFICACION_INEXISTENTE);
        }

        if (numero === 51109) {
            return new BadRequestException(message ?? MENSAJE_TELEFONO_O_CORREO_REQUERIDO);
        }

        return error;
    }
}
