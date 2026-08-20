import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { generarContraseniaTemporal, LARGO_SAL_BCRYPT, VUELTAS_DE_SAL } from '../../common/contrasenia';
import { ACCION_RESTABLECIMIENTO, BitacorasService, EventoDeBitacora } from '../bitacoras/bitacoras.service';
import { SesionesService } from '../auth/sesiones.service';
import { Rol } from '../roles/rol.entity';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CONTRASENIA_PROPIA, MENSAJE_NO_SOBRE_UNO_MISMO, MENSAJE_USUARIO_O_CORREO_REPETIDO } from './mensajes';

/**
 * Rol tal como lo ve el front en un usuario: el id para escribir y el nombre para
 * mostrar. Devolverlo con el nombre le ahorra a la grilla resolverlo por su cuenta.
 */
export interface RolAsignado {
    id: number;
    nombre: string;
}

/**
 * Forma que consume el front. `nombre` no es una columna de `Usuarios`: sale de
 * `Empleados.Nombre`, y `roles` de `RolesXUsuarios` (N:M, issue #24).
 */
export interface UsuarioRespuesta {
    id: number;
    usuario: string;
    nombre: string;
    correo: string;
    empleadoId: number;
    roles: RolAsignado[];
    activo: boolean;
    /**
     * Último ingreso exitoso, en ISO 8601 con `Z`, o `null` si el usuario nunca entró
     * (issue #31, criterio 2).
     *
     * Se serializa explícitamente y no se deja al serializador de Nest para que el
     * contrato diga la zona: el front convierte a hora local, y sin la `Z` tendría que
     * adivinar. `null` viaja como `null` — el texto 'Nunca' es cosa de la vista, y es el
     * `null` lo que manda los usuarios sin ingresar al final del orden (criterio 3).
     */
    ultimoAcceso: string | null;
}

/** Fila de `Usuarios` tal cual la devuelven los procedimientos de escritura. */
interface FilaUsuario {
    UsuarioID: number;
    NombreUsuario: string;
    Correo: string | null;
    EmpleadoID: number;
    Estado: boolean;
}

/**
 * Fila de las lecturas públicas —`sp_Usuarios_Listar` y `sp_Usuarios_Obtener` (#34)—,
 * que devuelven las dos la misma forma.
 *
 * `NombreEmpleado` viene de `Empleados.Nombre` (`Usuarios` no tiene columna de nombre
 * desde la #147) y `RolesJson` es el arreglo de roles serializado por el `FOR JSON PATH`
 * del procedimiento: `null` cuando el usuario no tiene ninguno.
 *
 * Lo que NO trae, y es a propósito: `ContraseniaHash`, `Sal`, `IntentosFallidos` ni
 * `BloqueadoHasta`. Eso es `FilaCredencial`, de un procedimiento distinto.
 */
interface FilaUsuarioLectura {
    UsuarioID: number;
    NombreUsuario: string;
    Correo: string | null;
    EmpleadoID: number;
    NombreEmpleado: string;
    Estado: boolean;
    UltimoAcceso: Date | null;
    RolesJson: string | null;
}

/**
 * Fila de `sp_Usuarios_ObtenerPorNombreOCorreo`. Es la única lectura que trae el hash
 * y la única que no filtra por `Estado`.
 *
 * Desde la #38 ya NO trae `Sal` (criterio 6): `bcrypt.compare` sólo necesita el hash
 * completo —la sal viene adentro—, así que esa columna viajaba sin que nadie la
 * leyera. El hash sí sigue viniendo, y es la única excepción del criterio 6: sin él no
 * hay comparación posible y no hay login. Es una excepción escrita, no escondida.
 */
interface FilaCredencial {
    UsuarioID: number;
    NombreUsuario: string;
    Correo: string | null;
    ContraseniaHash: string;
    EmpleadoID: number;
    Estado: boolean;
    IntentosFallidos: number;
    BloqueadoHasta: Date | null;
    Bloqueada: boolean;
    CoincidePorNombre: boolean;
}

/**
 * Lo que el módulo de autenticación necesita para validar un ingreso: la contraseña
 * hasheada, el estado y los roles asignados. No es la respuesta pública — el hash no
 * sale nunca del servidor.
 */
export interface CredencialDeUsuario {
    id: number;
    usuario: string;
    correo: string | null;
    empleadoId: number;
    activo: boolean;
    /** Hash bcrypt. Sólo lo usa `AuthService` para comparar. */
    contrasenia: string;
    rolesIds: number[];
    /** Intentos fallidos consecutivos acumulados (#30). */
    intentosFallidos: number;
    /**
     * Si la cuenta está bloqueada por intentos fallidos **en este momento** (#30).
     *
     * Lo resuelve la base, no la API: `BloqueadoHasta` viaja como DATETIME2 sin zona y
     * el driver lo entrega interpretado con el huso del proceso, así que compararlo en
     * JavaScript daba por vigente un bloqueo ya vencido. La hora la pone la base y la
     * compara la base.
     */
    bloqueada: boolean;
}

/** Fila de `sp_Usuarios_RegistrarIntentoFallido` (#30). */
interface FilaBloqueo {
    UsuarioID: number;
    IntentosFallidos: number;
    BloqueadoHasta: Date | null;
    Bloqueada: boolean;
}

/** Estado del bloqueo por intentos fallidos después de escribirlo (#30). */
export interface EstadoDeBloqueo {
    intentosFallidos: number;
    /** Resuelta por la base contra su propio reloj; ver `CredencialDeUsuario`. */
    bloqueada: boolean;
}

/** Fila de `sp_RolesXUsuarios_ListarPorUsuario`. */
interface FilaRol {
    RolID: number;
    Nombre: string;
    Descripcion: string | null;
    Estado: boolean;
}

/** El SP recibe la lista de roles como CSV de identificadores y la abre con `STRING_SPLIT`. */
const aCsv = (rolesIds: number[]): string => Array.from(new Set(rolesIds)).join(',');

/**
 * Toda escritura sobre `Usuarios` y `RolesXUsuarios` pasa por los procedimientos de
 * `sql/procedimientos/usuarios.sql` (criterio 6 de la #24): el ORM no emite INSERT,
 * UPDATE ni DELETE.
 *
 * Eso no es un lujo: `usuarios.save(usuario)` con `usuario.roles` cargado hace que
 * TypeORM sincronice `RolesXUsuarios` por su cuenta, así que mientras hubiera un
 * `save()` la relación la seguía escribiendo el ORM aunque el procedimiento existiera.
 *
 * Desde la #34 tampoco quedan lecturas por repositorio: el criterio 6 de ese tiquete pide
 * que `listar()` y `obtener()` vayan por `sp_Usuarios_Listar` y `sp_Usuarios_Obtener`, así
 * que `Usuarios` quedó parejo — nada de esta tabla pasa por el ORM. La entidad sigue
 * existiendo porque la usan las relaciones de otros módulos.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class UsuariosService {
    private readonly logger = new Logger(UsuariosService.name);

    constructor(
        // Sólo el de `Roles`, para validar los que se asignan. El de `Usuarios` se fue en
        // la #34: desde que las dos lecturas van por procedimiento, ninguna línea de este
        // servicio toca la tabla `Usuarios` por el ORM.
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        private readonly dataSource: DataSource,
        // Los dos vienen de módulos globales (`AuthModule` y `BitacorasModule`): no se
        // importan acá, que además sería una dependencia circular con auth.
        private readonly sesiones: SesionesService,
        private readonly bitacoras: BitacorasService
    ) {}

    /**
     * De la fila del procedimiento a lo que consume el front. Es la ÚNICA traducción de
     * las dos lecturas (#34): `sp_Usuarios_Listar` y `sp_Usuarios_Obtener` devuelven la
     * misma forma justamente para que no haya dos mapeos que puedan divergir.
     *
     * `UltimoAcceso` sale como ISO con `Z` (#31): la fecha llega ya en UTC por el
     * `useUTC: true` de la conexión, así que sólo hay que serializarla.
     */
    private aRespuesta(fila: FilaUsuarioLectura): UsuarioRespuesta {
        return {
            id: fila.UsuarioID,
            usuario: fila.NombreUsuario,
            nombre: fila.NombreEmpleado ?? '',
            correo: fila.Correo ?? '',
            empleadoId: fila.EmpleadoID,
            // `null` es «sin roles»: el procedimiento omite la columna entera cuando el
            // `FOR JSON` no tiene filas que serializar.
            roles: fila.RolesJson ? (JSON.parse(fila.RolesJson) as RolAsignado[]) : [],
            activo: Boolean(fila.Estado),
            ultimoAcceso: fila.UltimoAcceso ? new Date(fila.UltimoAcceso).toISOString() : null
        };
    }

    /** Los roles asignados, siempre por el procedimiento (criterio 6). */
    private async rolesDelUsuario(id: number): Promise<RolAsignado[]> {
        const filas: FilaRol[] = await this.ejecutar('EXEC sp_RolesXUsuarios_ListarPorUsuario @0', [id]);

        return filas.map((fila) => ({ id: fila.RolID, nombre: fila.Nombre }));
    }

    /**
     * La lista completa, por `sp_Usuarios_Listar` (criterio 6 de la #34).
     *
     * Una sola lectura para N usuarios: los roles vienen resueltos en la propia fila, así
     * que abrir la grilla no dispara una consulta de roles por usuario (trampa 2). La
     * contraseña no se devuelve nunca — el procedimiento ni la selecciona.
     */
    async listar(): Promise<UsuarioRespuesta[]> {
        const filas: FilaUsuarioLectura[] = await this.ejecutar('EXEC sp_Usuarios_Listar', []);

        return filas.map((fila) => this.aRespuesta(fila));
    }

    /**
     * Un usuario por identificador, por `sp_Usuarios_Obtener` (criterio 6 de la #34).
     *
     * El 404 'El usuario no existe.' lo produce el `THROW 50202` del procedimiento, que
     * `ejecutar()` traduce. Eso importa más de lo que parece: además de la grilla, este
     * método lo usan el alta (#32), la edición y el cambio de estado (#33), el login y
     * `GET /auth/sesion` (#26/#27), la lectura de la credencial (#28) y el
     * restablecimiento (#29) — seis caminos que dependen de ese 404.
     */
    async obtener(id: number): Promise<UsuarioRespuesta> {
        const filas: FilaUsuarioLectura[] = await this.ejecutar('EXEC sp_Usuarios_Obtener @0', [id]);

        return this.aRespuesta(filas[0]);
    }

    async crear(datos: CrearUsuarioDto): Promise<UsuarioRespuesta> {
        await this.validarRolesActivos(datos.rolesIds);

        const { hash, sal } = await this.hashear(datos.contrasenia);

        const filas: FilaUsuario[] = await this.ejecutar('EXEC sp_Usuarios_Insertar @0, @1, @2, @3, @4, @5, @6', [
            datos.usuario.trim(),
            datos.correo.trim(),
            hash,
            sal,
            datos.empleadoId,
            aCsv(datos.rolesIds),
            datos.activo ?? true
        ]);

        return this.obtener(filas[0].UsuarioID);
    }

    async actualizar(id: number, cambios: ActualizarUsuarioDto): Promise<UsuarioRespuesta> {
        // Existe o 404, por el mismo procedimiento que después devuelve el resultado.
        await this.obtener(id);

        if (cambios.rolesIds !== undefined) {
            await this.validarRolesActivos(cambios.rolesIds);
        }

        // Omitir la contraseña deja la actual; mandarla vacía sería un error del cliente.
        const credencial = cambios.contrasenia ? await this.hashear(cambios.contrasenia) : null;

        await this.dataSource.transaction(async (manager) => {
            // La sal pasa por una variable tipada: el driver tipa los parámetros por su
            // valor, así que el `null` de "no cambiar la contraseña" viaja como `nvarchar` y
            // SQL Server no lo convierte solo al `varbinary` que declara el procedimiento.
            // La conversión no puede ir en la propia llamada: `EXEC` no acepta expresiones.
            await this.ejecutar(
                `DECLARE @sal VARBINARY(64) = CONVERT(VARBINARY(64), @4);
                 EXEC sp_Usuarios_Actualizar @0, @1, @2, @3, @sal, @5, @6, @7;`,
                [
                    id,
                    cambios.usuario?.trim() || null,
                    cambios.correo === undefined ? null : cambios.correo.trim(),
                    credencial?.hash ?? null,
                    credencial?.sal ?? null,
                    cambios.empleadoId ?? null,
                    // `null` no toca la relación: el PATCH que sólo cambia el correo no repone roles.
                    cambios.rolesIds === undefined ? null : aCsv(cambios.rolesIds),
                    cambios.activo ?? null
                ],
                manager
            );

            /*
             * Estrenar contraseña desbloquea, también por acá (#30, criterio 4).
             *
             * Este PATCH es el diálogo de edición de la grilla, y sin esto un
             * administrador podía cambiarle la contraseña a una cuenta bloqueada,
             * entregársela, y el usuario seguía sin poder entrar hasta que venciera la
             * ventana — con el mensaje del bloqueo y sin que nadie entendiera por qué.
             * El restablecimiento (#29) y el cambio propio (#28) ya desbloqueaban: éste
             * era el único camino de contraseña que no.
             *
             * Sólo cuando la contraseña viaja: un PATCH que corrige el correo no tiene
             * por qué levantar un bloqueo.
             */
            if (credencial) {
                await this.reiniciarIntentos(id, manager);
            }
        });

        return this.obtener(id);
    }

    /**
     * Alta y baja lógica. Su propio SP: el endpoint de desactivar no toca nada más.
     *
     * `solicitanteId` es quien pide la operación, y está para el criterio 4 de la #33:
     * nadie puede cambiar su propio estado. Se rechaza **cualquier** cambio propio y no
     * sólo la desactivación, porque activarse a uno mismo es imposible en la práctica
     * —con la cuenta desactivada no hay sesión con la que pedirlo— y una regla sin
     * excepciones es más fácil de sostener que una que distingue el valor.
     */
    async cambiarEstado(id: number, activo: boolean, solicitanteId: number): Promise<UsuarioRespuesta> {
        // El chequeo de existencia lo hace `obtener()` desde la #34: `buscar()` ya no
        // existe, porque esta lectura va por `sp_Usuarios_Obtener` y su THROW 50202 es el
        // que produce el 404.
        await this.obtener(id);
        this.rechazarSobreUnoMismo(id, solicitanteId);
        await this.ejecutar('EXEC sp_Usuarios_CambiarEstado @0, @1', [id, activo]);

        /*
         * Desactivar cierra las sesiones abiertas del afectado, como ya hace el
         * restablecimiento de la #29.
         *
         * El criterio 3 se cumple sin esto —el guard mata la sesión en la petición
         * siguiente, porque `sp_Permisos_ListarPorUsuario` filtra por `Usuarios.Estado`—,
         * pero dejar viva una sesión de una cuenta que acaba de perder el acceso es
         * apostar a que la próxima petición llegue pronto. Sin `conservar`: el afectado no
         * es quien pide la operación (eso lo garantiza `rechazarSobreUnoMismo`).
         *
         * Sólo al desactivar: activar no tiene ninguna sesión que invalidar.
         */
        if (!activo) {
            this.sesiones.cerrarLasDe(id);
        }

        return this.obtener(id);
    }

    /**
     * El SP borra el usuario y sus filas de `RolesXUsuarios` en una transacción.
     *
     * `solicitanteId` cumple el criterio 4 de la #33, igual que en [[cambiarEstado]]:
     * borrarse a uno mismo es la versión irreversible de dejarse afuera.
     */
    async eliminar(id: number, solicitanteId: number): Promise<void> {
        await this.obtener(id);
        this.rechazarSobreUnoMismo(id, solicitanteId);

        await this.ejecutar('EXEC sp_Usuarios_Eliminar @0', [id]);
    }

    /**
     * Criterio 4 de la #33. Va acá, en el servicio, y no en el controlador ni en el
     * procedimiento: no es una regla de los datos —la fila es válida igual— sino de
     * **quién** pide la operación, y el servicio es el único punto por el que pasan los
     * dos caminos que hay que cerrar.
     */
    private rechazarSobreUnoMismo(id: number, solicitanteId: number): void {
        if (id === solicitanteId) {
            throw new BadRequestException(MENSAJE_NO_SOBRE_UNO_MISMO);
        }
    }

    /**
     * La credencial de quien intenta entrar, buscada por nombre de usuario **o** por
     * correo, sin distinguir mayúsculas (criterio 1 de la #26). Sólo para el módulo de
     * autenticación: es la única lectura que devuelve el hash.
     *
     * La consulta la hace `sp_Usuarios_ObtenerPorNombreOCorreo` (criterio 6), que no
     * filtra por `Estado`: el usuario desactivado tiene que encontrarse para que el
     * login pueda responder el mensaje del criterio 4 en vez del genérico.
     *
     * `Correo` todavía no es único (#17), así que la búsqueda puede traer varias filas:
     *
     * - Si el identificador coincide con un `NombreUsuario` —que sí es único— gana esa
     *   fila. Rechazar por ambigüedad acá dejaría sin login a cualquier cuenta cuyo
     *   nombre otra persona se ponga como correo.
     * - Si sólo coincide por correo y hay más de una cuenta, el ingreso se rechaza con
     *   el mensaje genérico: elegir una al azar sería dejar entrar a la cuenta
     *   equivocada con la contraseña que corresponda.
     */
    async buscarPorNombreOCorreoConContrasenia(identificador: string): Promise<CredencialDeUsuario | null> {
        const filas: FilaCredencial[] = await this.ejecutar('EXEC sp_Usuarios_ObtenerPorNombreOCorreo @0', [identificador.trim()]);

        if (filas.length === 0) {
            return null;
        }

        // El SP ya ordena la coincidencia por nombre primero.
        const porNombre = filas.filter((fila) => fila.CoincidePorNombre);
        const elegida = porNombre[0];

        if (!elegida) {
            if (filas.length > 1) {
                this.logger.warn(`El identificador de ingreso corresponde a ${filas.length} cuentas por correo: se rechaza por ambigüedad.`);

                throw new UnauthorizedException('Usuario o contraseña incorrectos.');
            }

            return this.aCredencial(filas[0]);
        }

        return this.aCredencial(elegida);
    }

    private async aCredencial(fila: FilaCredencial): Promise<CredencialDeUsuario> {
        const roles = await this.rolesDelUsuario(fila.UsuarioID);

        return {
            id: fila.UsuarioID,
            usuario: fila.NombreUsuario,
            correo: fila.Correo,
            empleadoId: fila.EmpleadoID,
            activo: Boolean(fila.Estado),
            contrasenia: fila.ContraseniaHash,
            rolesIds: roles.map((rol) => rol.id),
            intentosFallidos: fila.IntentosFallidos,
            bloqueada: Boolean(fila.Bloqueada)
        };
    }

    /**
     * La credencial del usuario de la sesión, buscada por id (issue #28). No hay un SP
     * que lea el hash por identificador: `sp_Usuarios_ObtenerPorNombreOCorreo` es el
     * único que lo devuelve, y `NombreUsuario` es único, así que se resuelve el nombre
     * con `obtener()` y se reusa ese procedimiento en vez de crear uno nuevo.
     */
    async credencialDe(id: number): Promise<CredencialDeUsuario> {
        const usuario = await this.obtener(id);
        const credencial = await this.buscarPorNombreOCorreoConContrasenia(usuario.usuario);

        if (!credencial) {
            throw new NotFoundException('El usuario no existe.');
        }

        return credencial;
    }

    /**
     * Cambia **sólo** la contraseña, por su propio procedimiento (criterio 6 de la
     * #28): `sp_Usuarios_Actualizar` también podría, pero además puede tocar roles y
     * estado, y este camino lo usa un endpoint sin permisos de administración.
     *
     * Quién puede cambiarla y contra qué se valida la actual es decisión de
     * `AuthService`: acá sólo llega la contraseña nueva ya autorizada.
     */
    async actualizarContrasenia(id: number, contrasenia: string, ejecutor?: EntityManager): Promise<void> {
        const { hash, sal } = await this.hashear(contrasenia);

        // La sal viaja por una variable tipada por la misma razón que en `actualizar()`:
        // el driver tipa los parámetros por su valor y `EXEC` no acepta expresiones.
        await this.ejecutar(
            `DECLARE @sal VARBINARY(64) = CONVERT(VARBINARY(64), @2);
             EXEC sp_Usuarios_ActualizarContrasenia @0, @1, @sal;`,
            [id, hash, sal],
            ejecutor
        );
    }

    /**
     * La contraseña y el evento que la explica, en **una sola transacción**.
     *
     * Desde la #29 esos dos eventos —restablecimiento y cambio— no son sólo auditoría:
     * son el dato que dice si la contraseña vigente es temporal. Escribirlos por
     * separado deja dos medias verdades posibles, y una es grave: si el UPDATE pasa y el
     * INSERT falla, el usuario queda con una contraseña que **nadie conoce** (el
     * administrador recibió el error y no llegó a ver la temporal) y sin obligación de
     * cambiarla. Con la transacción, o pasan las dos cosas o no pasa ninguna, y quien
     * llamó puede reintentar sin haber roto nada.
     */
    async actualizarContraseniaAuditada(id: number, contrasenia: string, evento: EventoDeBitacora): Promise<void> {
        await this.dataSource.transaction(async (manager) => {
            await this.actualizarContrasenia(id, contrasenia, manager);

            // Estrenar contraseña desbloquea la cuenta (#30, criterio 4): en el
            // restablecimiento es la herramienta que tiene el administrador para
            // devolver el acceso sin esperar los quince minutos (RF-004), y en el
            // cambio propio el usuario ya probó que conoce la contraseña vigente.
            // Va acá y no dentro de `sp_Usuarios_ActualizarContrasenia` para que esas
            // dos columnas tengan un solo procedimiento que las escriba.
            await this.reiniciarIntentos(id, manager);

            await this.bitacoras.registrarObligatorio(evento, manager);
        });
    }

    /**
     * Un intento de ingreso fallido (criterios 1 y 2 de la #30). Devuelve el estado
     * resultante: si `bloqueada` es `true`, fue ESTE intento el que bloqueó la cuenta y
     * el login responde el mensaje del bloqueo.
     *
     * La ventana la calcula el procedimiento con `SYSDATETIME()`: la API no manda
     * fechas, porque es la base la que después las compara.
     */
    async registrarIntentoFallido(id: number): Promise<EstadoDeBloqueo> {
        const filas: FilaBloqueo[] = await this.ejecutar('EXEC sp_Usuarios_RegistrarIntentoFallido @0', [id]);

        return { intentosFallidos: filas[0].IntentosFallidos, bloqueada: Boolean(filas[0].Bloqueada) };
    }

    /** Contador en 0 y bloqueo limpio (criterio 4 de la #30). */
    async reiniciarIntentos(id: number, manager?: EntityManager): Promise<void> {
        await this.ejecutar('EXEC sp_Usuarios_ReiniciarIntentos @0', [id], manager);
    }

    /**
     * Restablece la contraseña de OTRO usuario (issue #29, SEG-04, USR-04, RF-004).
     *
     * Devuelve la contraseña temporal en claro, y esa es la **única** vez que existe:
     * no se guarda, no se loguea y no hay forma de volver a verla. Si el administrador
     * la pierde, se restablece de nuevo.
     *
     * Reusa `sp_Usuarios_ActualizarContrasenia` de la #28 (criterio 6): este tiquete no
     * crea procedimientos.
     *
     * El evento de bitácora es lo que sostiene el criterio 3 —`debeCambiarContrasenia`
     * se deriva de él—, así que se escribe en la **misma transacción** que la
     * contraseña: si no se puede registrar, la contraseña tampoco cambia y el
     * administrador puede reintentar. Las sesiones se cierran después, con las dos
     * escrituras ya confirmadas.
     */
    async restablecerContrasenia(id: number, administradorId: number, direccionIp?: string | null): Promise<{ contraseniaTemporal: string }> {
        const usuario = await this.obtener(id);

        // El autoservicio es la #28: acá el administrador no conoce la contraseña
        // actual, y para la propia no hace falta generarse una temporal.
        if (id === administradorId) {
            throw new BadRequestException(MENSAJE_CONTRASENIA_PROPIA);
        }

        const contraseniaTemporal = generarContraseniaTemporal();

        // Criterio 5: quién restableció (`usuarioId`) y a quién (`registroAfectadoId`),
        // sin el valor ni su hash en ninguna columna ni en la descripción.
        //
        // Va junto con el UPDATE en una transacción: si el evento no se puede escribir,
        // la contraseña tampoco cambia. Sin eso, un fallo de la bitácora dejaba al
        // usuario con una temporal que nadie conoce.
        await this.actualizarContraseniaAuditada(id, contraseniaTemporal, {
            usuarioId: administradorId,
            direccionIp: direccionIp ?? null,
            modulo: 'usuarios',
            accion: ACCION_RESTABLECIMIENTO,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Usuarios',
            registroAfectadoId: id,
            descripcion: `Restablecimiento de la contraseña del usuario "${usuario.usuario}".`
        });

        // Sin `conservar` (trampa 7): el afectado no es quien pide el cambio, y no
        // puede seguir navegando con la sesión que abrió con la contraseña vieja.
        this.sesiones.cerrarLasDe(id);

        return { contraseniaTemporal };
    }

    /** Deja constancia del ingreso y reinicia el contador de intentos fallidos. */
    async registrarAcceso(id: number): Promise<void> {
        await this.ejecutar('EXEC sp_Usuarios_RegistrarAcceso @0', [id]);
    }

    /**
     * El ÚNICO lugar que decide cómo se hashea una contraseña. Que siga siendo el único.
     *
     * Qué es `Usuarios.Sal` y por qué (#38, criterio 1). El criterio está redactado
     * sobre la premisa de que "no se usa la columna de sal", y no es lo que hay: se usa
     * desde la #147. Vale dejarlo escrito acá porque quien lea el repo sin contexto va a
     * pensar lo mismo que el tiquete.
     *
     * bcrypt genera una sal aleatoria por contraseña y la EMBEBE en el resultado: el
     * hash de 60 caracteres es `$2b$10$<22 de sal><31 del digest>`. Esa sal es la del
     * RNF-002 y ya está cumpliendo su función — es lo que hace que dos usuarios con la
     * misma contraseña tengan hashes distintos, que es la propiedad que una sal aporta.
     *
     * `Sal` guarda esos 29 caracteres de prefijo, o sea la MISMA sal, aparte, para
     * satisfacer la estructura del schema (`VARBINARY(64) NOT NULL`, que hay que llenar
     * con algo real y no con relleno). No es una segunda sal ni un pepper.
     *
     * Lo que deliberadamente NO se hace: generar una sal independiente y hashear
     * `sal + contraseña`. No mejora nada sobre lo que bcrypt ya hace, invalidaría todas
     * las contraseñas existentes y armar el pepper a mano suele empeorarlo. Se acordó
     * esta interpretación antes de escribir el tiquete; está explicada en el PR y en
     * `docs/CONTEXTO-DESARROLLO.md`.
     *
     * El coste y la variante viven en `common/contrasenia.ts`, junto al detector que
     * usa el login para saber si un hash guardado quedó viejo (criterio 5).
     */
    private async hashear(contrasenia: string): Promise<{ hash: string; sal: Buffer }> {
        const hash = await bcrypt.hash(contrasenia, VUELTAS_DE_SAL);

        return { hash, sal: Buffer.from(hash.slice(0, LARGO_SAL_BCRYPT), 'utf8') };
    }

    /**
     * El SP también lo valida y es la última palabra, pero acá se puede nombrar cada rol
     * que sobra: el 400 le sirve al front para saber qué opción está de más.
     */
    private async validarRolesActivos(rolesIds: number[]): Promise<void> {
        const ids = Array.from(new Set(rolesIds ?? []));

        // Criterio 4. El mismo mensaje que muestra el diálogo y que devuelve el SP.
        if (ids.length === 0) {
            throw new BadRequestException('Debe asignar al menos un rol al usuario.');
        }

        const existentes = await this.roles
            .createQueryBuilder('rol')
            .select(['rol.id'])
            .where('rol.id IN (:...ids)', { ids })
            .andWhere('rol.activo = :activo', { activo: true })
            .getMany();

        const desconocidos = ids.filter((id) => !existentes.some((rol) => rol.id === id));

        if (desconocidos.length > 0) {
            throw new BadRequestException(`Hay roles que no existen o están inactivos: ${desconocidos.join(', ')}.`);
        }
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde. Las
     * validaciones también se hacen antes en la API, pero el SP es la última palabra:
     * si dos altas simultáneas pasan el chequeo previo, acá se convierte en un 409 y no
     * en un 500.
     */
    private async ejecutar<T>(sentencia: string, parametros: unknown[], ejecutor: Pick<DataSource, 'query'> | Pick<EntityManager, 'query'> = this.dataSource): Promise<T> {
        try {
            return (await ejecutor.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero, message } = error as { number?: number; message?: string };

            if (numero === 50202) {
                throw new NotFoundException('El usuario no existe.');
            }

            /*
             * El 50203 cubre el nombre repetido y, desde la #32, también el correo
             * repetido: el criterio 3 pide un solo mensaje para los dos casos, así que
             * comparten código y texto en el procedimiento y acá.
             */
            if (numero === 50203) {
                throw new ConflictException(MENSAJE_USUARIO_O_CORREO_REPETIDO);
            }

            if (numero === 50204) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50205) {
                throw new BadRequestException('El empleado seleccionado no existe.');
            }

            if (numero === 50206) {
                throw new BadRequestException('Debe asignar al menos un rol al usuario.');
            }

            // El 50207 nombra los roles que sobran: el mensaje del SP ya es el útil.
            if (numero === 50207) {
                throw new BadRequestException(message ?? 'Hay roles que no existen o están inactivos.');
            }

            /*
             * 547 es la violación de llave foránea. `sp_Usuarios_Eliminar` vacía
             * `RolesXUsuarios`, pero un usuario con movimientos (Bitacoras, Compras,
             * Facturas...) no se puede borrar, y eso está bien: para eso está la baja
             * lógica. Sin traducirlo el cliente recibía un 500 sin explicación.
             */
            if (numero === 547) {
                throw new BadRequestException('No se puede eliminar: el usuario tiene movimientos registrados. Desactivalo en vez de borrarlo.');
            }

            throw error;
        }
    }
}
