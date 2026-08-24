import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { esquemaDesactualizado } from '../../common/contrasenia';
import { ACCION_CAMBIO_DE_CONTRASENIA, BitacorasService } from '../bitacoras/bitacoras.service';
import { UsuariosService, UsuarioRespuesta } from '../usuarios/usuarios.service';
import { RolesService, RolRespuesta } from '../roles/roles.service';
import { CambiarContraseniaDto } from './dto/cambiar-contrasenia.dto';
import { LoginDto } from './dto/login.dto';
import { PermisosDeUsuarioService } from './permisos-de-usuario.service';
import { SesionesService } from './sesiones.service';

/** Lo que devuelven tanto el login como `GET /auth/sesion`. */
export interface SesionRespuesta {
    usuario: UsuarioRespuesta;
    /**
     * Todos los roles del usuario (RF-009, issue #24), con sus permisos. Es una lista
     * incluso cuando tiene uno solo: el front ya no razona con un rol propio.
     *
     * Para decidir qué puede hacer, lo que vale es `permisos` — la unión que resolvió
     * el servidor. `roles` es para mostrar.
     */
    roles: RolRespuesta[];
    /** Permisos efectivos resueltos en el servidor. El cliente no los envía nunca. */
    permisos: string[];
    /**
     * `true` mientras la contraseña vigente sea la temporal que generó un
     * restablecimiento (criterio 3 de la #29). El front lo usa para abrir el cambio
     * obligatorio en vez de llevar al panel; el guard lo vuelve a resolver por su
     * cuenta en cada petición, así que mentir acá no abre ninguna puerta.
     */
    debeCambiarContrasenia: boolean;
}

/** Mensaje único de la #26: no se confirma qué usuarios existen. */
const MENSAJE_CREDENCIALES = 'Usuario o contraseña incorrectos.';

/**
 * Acción del rastro que deja el rehash del criterio 5 de la #38.
 *
 * Deliberadamente distinta de `ACCION_CAMBIO_DE_CONTRASENIA`: ese literal tiene un
 * significado funcional desde la #29 —cancela la obligación de definir una contraseña
 * nueva— y un rehash automático no puede cancelar nada.
 */
const ACCION_REHASH_DE_CONTRASENIA = 'Rehash de contraseña';

/** Texto literal del criterio 2 de la #30. */
const MENSAJE_CUENTA_BLOQUEADA = 'La cuenta está bloqueada temporalmente por intentos fallidos. Intente nuevamente en unos minutos.';

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(
        private readonly usuariosService: UsuariosService,
        private readonly rolesService: RolesService,
        private readonly sesiones: SesionesService,
        private readonly permisosDeUsuario: PermisosDeUsuarioService,
        private readonly bitacoras: BitacorasService
    ) {}

    /**
     * Valida credenciales, abre la sesión del lado del servidor y devuelve su
     * identificador junto con el usuario. El identificador viaja al navegador en una
     * cookie `httpOnly`, no en el cuerpo: ningún script del front lo ve (issue #25).
     */
    async login({ usuario: identificador, contrasenia }: LoginDto, direccionIp?: string | null): Promise<{ identificador: string; sesion: SesionRespuesta }> {
        // Nombre de usuario o correo, indistinto (criterio 1 de la #26): lo resuelve
        // `sp_Usuarios_ObtenerPorNombreOCorreo`.
        const credencial = await this.usuariosService.buscarPorNombreOCorreoConContrasenia(identificador);

        // Usuario inexistente: el mensaje genérico y nada que escribir — sin fila no hay
        // contador que sumar, y por eso una cuenta que no existe NUNCA puede recibir el
        // mensaje del bloqueo (#30, criterio 3 de la #26).
        if (!credencial) {
            throw new UnauthorizedException(MENSAJE_CREDENCIALES);
        }

        /*
         * Cuenta bloqueada (criterios 2 y 3 de la #30): se corta ACÁ, antes de comparar
         * la contraseña. Ese orden es lo que hace que el criterio 3 se cumpla solo — con
         * la contraseña correcta la respuesta es exactamente la misma que con la
         * incorrecta, así que el bloqueo no filtra si el atacante acertó.
         *
         * El mensaje sí revela que la cuenta existe, y eso es intencional: lo pide el
         * criterio 2 aunque tense con el mensaje único de la #26. Lo que no puede
         * revelar es nada más que eso.
         */
        if (credencial.bloqueada) {
            throw new UnauthorizedException(MENSAJE_CUENTA_BLOQUEADA);
        }

        if (!(await bcrypt.compare(contrasenia, credencial.contrasenia))) {
            throw new UnauthorizedException(await this.contarIntentoFallido(credencial.id, credencial.intentosFallidos, direccionIp));
        }

        /*
         * Contraseña correcta contra una cuenta inactiva: no es un fallo de credenciales
         * y no suma al contador (§4.c del documento del tiquete). El fallo de contraseña
         * contra una cuenta inactiva sí cuenta, y ya lo contó la rama de arriba.
         */
        if (!credencial.activo) {
            throw new UnauthorizedException('El usuario está inactivo. Contactá a un administrador.');
        }

        const roles = await this.rolesDelUsuario(credencial.rolesIds);

        // Los mismos permisos que va a validar el guard, resueltos por el SP: si acá se
        // devolvieran los permisos de los roles podrían incluirse permisos desactivados
        // y el front mostraría opciones que la API rechaza. El SP ya devuelve la unión
        // de todos los roles activos (criterio 3 de la #24).
        const permisos = await this.permisosDeUsuario.listar(credencial.id);

        if (permisos.length === 0) {
            throw new UnauthorizedException('Los roles asignados no tienen permisos habilitados. Contactá a un administrador.');
        }

        // Criterio 5 de la #38. Va acá, con el login ya resuelto, porque necesita la
        // contraseña en claro y este es el único momento en que existe.
        await this.recalcularHashSiHaceFalta(credencial, contrasenia, direccionIp);

        await this.dejarConstanciaDelAcceso(credencial.id, direccionIp);

        // El hash nunca sale del servidor: la respuesta pública se lee aparte, sin la
        // contraseña (la columna es `select: false`).
        const usuario = await this.usuariosService.obtener(credencial.id);

        return {
            identificador: this.sesiones.abrir(credencial.id),
            sesion: { usuario, roles, permisos, debeCambiarContrasenia: await this.bitacoras.debeCambiarContrasenia(credencial.id) }
        };
    }

    /**
     * Recalcula el hash de la contraseña cuando el que está guardado no corresponde al
     * esquema vigente (criterio 5 de la #38): el patrón "rehash on login".
     *
     * Es lo que hace que un cambio futuro de coste o de algoritmo no obligue a una
     * migración masiva ni a invalidar contraseñas: cada usuario migra sola la suya la
     * próxima vez que entra, y mientras no entre su hash viejo sigue validando.
     *
     * Sólo se llega acá con el login YA exitoso —`bcrypt.compare` dio verdadero, la
     * cuenta está activa y tiene permisos—, así que un intento fallido nunca recalcula
     * nada. Y necesita la contraseña en claro, que existe únicamente dentro de este
     * método del login; no hay forma de hacerlo en un proceso aparte, y está bien que
     * sea así.
     *
     * Dos decisiones que no son cosméticas:
     *
     * - **Escribe por `actualizarContrasenia` y NO por `actualizarContraseniaAuditada`.**
     *   Ese otro camino deja la bitácora de 'Cambio de contraseña', y desde la #29 ese
     *   evento no es auditoría: es el dato que CANCELA la obligación de definir una
     *   contraseña nueva. Un rehash silencioso que lo escribiera desactivaría el
     *   `debeCambiarContrasenia` de un restablecimiento sin que el usuario haya cambiado
     *   nada — se quedaría con la temporal, para siempre y sin aviso. El rastro va con
     *   su propia acción y por `registrar`, que es auditoría de verdad.
     *
     * - **Un fallo no puede tumbar el login.** Esto es mantenimiento, igual que el sello
     *   de último acceso de la #31: el usuario ya probó quién es. Si el UPDATE falla, se
     *   completa el ingreso con el hash viejo —que sigue siendo válido— y el próximo
     *   login lo vuelve a intentar.
     */
    private async recalcularHashSiHaceFalta(credencial: { id: number; contrasenia: string }, contraseniaEnClaro: string, direccionIp?: string | null): Promise<void> {
        if (!esquemaDesactualizado(credencial.contrasenia)) {
            return;
        }

        try {
            await this.usuariosService.actualizarContrasenia(credencial.id, contraseniaEnClaro);
        } catch (excepcion) {
            this.logger.error('No se pudo recalcular el hash de la contraseña al iniciar sesión.', excepcion instanceof Error ? excepcion.stack : String(excepcion));

            // Sin rastro tampoco: no pasó nada que auditar, y el error ya está en el log.
            return;
        }

        await this.bitacoras.registrar({
            usuarioId: credencial.id,
            direccionIp: direccionIp ?? null,
            modulo: 'auth',
            accion: ACCION_REHASH_DE_CONTRASENIA,
            descripcion: 'El hash de la contraseña se recalculó con el esquema vigente al iniciar sesión.'
        });
    }

    /**
     * Bitácora del ingreso y sello de último acceso (criterio 5 de la #26; adelanta la
     * #31). Son dos cosas distintas: `Bitacoras` guarda el evento con su IP y
     * `sp_Usuarios_RegistrarAcceso` actualiza `Usuarios.UltimoAcceso` y reinicia los
     * intentos fallidos.
     *
     * Es información de seguimiento: si falla, el login se completa igual. Nadie queda
     * afuera del sistema porque no se pudo auditar. `BitacorasService.registrar` ya se
     * traga sus propios errores; el `try` cubre al procedimiento del último acceso.
     */
    private async dejarConstanciaDelAcceso(usuarioId: number, direccionIp?: string | null): Promise<void> {
        // Se toma antes del UPDATE porque es el "antes" que exige
        // CH_Bitacoras_CoherenciaValores para un evento UPDATE (#128, resolución (a)
        // de docs/TIQUETES-121-136.md): un login no es un INSERT/UPDATE/DELETE de
        // ninguna fila propia, así que se registra como el UPDATE que sí ocurre de
        // verdad sobre Usuarios.UltimoAcceso.
        const ultimoAccesoAnterior = (await this.usuariosService.obtener(usuarioId)).ultimoAcceso;

        try {
            await this.usuariosService.registrarAcceso(usuarioId);

            // Criterio 4 de la #30: contador en 0 y bloqueo limpio. Es su propio
            // procedimiento desde este tiquete — `sp_Usuarios_RegistrarAcceso` ya no
            // reinicia el contador por su cuenta.
            //
            // Va dentro del mismo `try` que el sello de acceso, y por la misma razón:
            // nadie se queda afuera del sistema porque no se pudo escribir seguimiento.
            // Una cuenta que acaba de entrar no estaba bloqueada, así que lo único que
            // se pierde si esto falla es el contador viejo, y el próximo ingreso lo
            // vuelve a intentar.
            await this.usuariosService.reiniciarIntentos(usuarioId);
        } catch (excepcion) {
            this.logger.error('No se pudo registrar el último acceso del usuario.', excepcion instanceof Error ? excepcion.stack : String(excepcion));
        }

        const ultimoAccesoNuevo = (await this.usuariosService.obtener(usuarioId)).ultimoAcceso;

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp: direccionIp ?? null,
            modulo: 'auth',
            accion: 'Inicio de sesión',
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Usuarios',
            registroAfectadoId: usuarioId,
            valoresAnteriores: JSON.stringify({ ultimoAcceso: ultimoAccesoAnterior }),
            valoresNuevos: JSON.stringify({ ultimoAcceso: ultimoAccesoNuevo }),
            descripcion: 'Ingreso exitoso a la aplicación.'
        });
    }

    /**
     * Estado actual de la sesión. Reemplaza al `localStorage` del front: el usuario y
     * sus permisos los dice el servidor, no el cliente.
     *
     * `permisos` llega ya resuelto por el guard con `sp_Permisos_ListarPorUsuario`, así
     * que no se vuelve a consultar y no hay forma de que difiera de lo que se valida.
     */
    async sesionActual(usuarioId: number, permisos: string[]): Promise<SesionRespuesta> {
        const usuario = await this.usuariosService.obtener(usuarioId);
        const roles = await this.rolesDelUsuario(usuario.roles.map((rol) => rol.id));

        return { usuario, roles, permisos, debeCambiarContrasenia: await this.bitacoras.debeCambiarContrasenia(usuarioId) };
    }

    /**
     * Cierra la sesión y deja constancia de la salida (criterio 4 de la #27, AUD-01).
     *
     * El par simétrico de `dejarConstanciaDelAcceso`: misma llamada a la bitácora con
     * otra acción, sin SQL nuevo — `sp_Bitacoras_Insertar` ya existe desde la #25 y
     * `FechaHora` la pone la base con `DEFAULT SYSDATETIME()`.
     *
     * Primero se invalida la sesión y después se audita: si la bitácora falla, la sesión
     * ya está cerrada. Quedarse dentro del sistema porque no se pudo escribir un
     * registro sería lo peor de los dos mundos, y `registrar` ya se traga sus errores.
     */
    async cerrar(identificador: string | undefined, usuarioId: number, direccionIp?: string | null): Promise<void> {
        this.sesiones.cerrar(identificador);

        // El cierre de sesión no cambia ninguna columna de `Usuarios` — a diferencia
        // del login no hay UPDATE real al que anclarse. Se registra igual con
        // `ultimoAcceso` sin cambios (antes = después) para cumplir
        // CH_Bitacoras_CoherenciaValores sin inventar un valor falso; queda anotado en
        // docs/DUDAS-121-136.md [esquema] que la alternativa limpia es una tabla de
        // eventos de sesión que no exija "antes/después" de una fila.
        const ultimoAcceso = (await this.usuariosService.obtener(usuarioId)).ultimoAcceso;

        await this.bitacoras.registrar({
            usuarioId,
            direccionIp: direccionIp ?? null,
            modulo: 'auth',
            accion: 'Cierre de sesión',
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Usuarios',
            registroAfectadoId: usuarioId,
            valoresAnteriores: JSON.stringify({ ultimoAcceso }),
            valoresNuevos: JSON.stringify({ ultimoAcceso }),
            descripcion: 'Salida de la aplicación solicitada por el usuario.'
        });
    }

    /**
     * Cambia la contraseña del usuario de la sesión (issue #28, SEG-03, RF-003).
     *
     * El `usuarioId` lo pone el guard desde la cookie y nunca el cuerpo de la petición
     * (trampa 4): este endpoint no puede tocar la contraseña de nadie más.
     *
     * La contraseña actual se compara con `bcrypt.compare` en la aplicación — la base
     * no puede hacerlo, porque el hash lleva la sal adentro y la comparación es del
     * algoritmo, no de SQL Server (trampa 2).
     */
    async cambiarContrasenia(usuarioId: number, { contraseniaActual, contraseniaNueva }: CambiarContraseniaDto, identificadorDeSesion?: string, direccionIp?: string | null): Promise<void> {
        const credencial = await this.usuariosService.credencialDe(usuarioId);

        /*
         * Criterio 2: mensaje propio, distinto del genérico del login. Acá no hay nada
         * que ocultar — el usuario ya está autenticado y es su propia cuenta.
         *
         * Es un 400 y NO un 401 a propósito: la sesión es válida, lo que está mal es un
         * dato del cuerpo. Con un 401 el cliente lo leía como "se perdió la sesión" y
         * sacaba al usuario al login en vez de mostrar el mensaje (el 401 se maneja en
         * un solo lugar, `services/api/cliente.ts`).
         */
        if (!(await bcrypt.compare(contraseniaActual, credencial.contrasenia))) {
            throw new BadRequestException('La contraseña actual es incorrecta.');
        }

        /*
         * Criterio 4 de la #28: NINGÚN valor de contraseña en la bitácora — ni en
         * claro, ni hasheado, ni en `valoresAnteriores`/`valoresNuevos`.
         *
         * Desde la #29 este registro es obligatorio y ya no best-effort: es el que
         * cancela el `debeCambiarContrasenia` que dejó un restablecimiento. Si se
         * perdiera, el usuario quedaría obligado a cambiar una contraseña que ya cambió.
         * Por eso va en la MISMA transacción que el UPDATE: o cambian las dos cosas, o
         * ninguna, y el usuario puede reintentar sobre un estado consistente.
         */
        await this.usuariosService.actualizarContraseniaAuditada(usuarioId, contraseniaNueva, {
            usuarioId,
            direccionIp: direccionIp ?? null,
            modulo: 'auth',
            accion: ACCION_CAMBIO_DE_CONTRASENIA,
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Usuarios',
            registroAfectadoId: usuarioId,
            descripcion: 'El usuario cambió su propia contraseña.'
        });

        // Con las dos escrituras confirmadas: las demás sesiones dejan de valer y la
        // actual se conserva, que es la de quien acaba de probar que conoce su
        // contraseña. No lo piden los criterios: se menciona en el PR.
        this.sesiones.cerrarLasDe(usuarioId, identificadorDeSesion);
    }

    /**
     * Suma el intento fallido, audita y devuelve el mensaje que corresponde (criterios
     * 1, 2 y 5 de la #30).
     *
     * Si este intento fue el que bloqueó la cuenta, el mensaje es el del bloqueo; si no,
     * el genérico de la #26. La bitácora va por `registrar` y no por
     * `registrarObligatorio`: acá es auditoría y el estado vive en las columnas de
     * `Usuarios` —al revés de la #29, donde el evento *era* el estado—, así que un fallo
     * al auditar no puede impedir que el intento cuente ni que la cuenta se bloquee.
     */
    private async contarIntentoFallido(usuarioId: number, intentosFallidosAntes: number, direccionIp?: string | null): Promise<string> {
        const { intentosFallidos, bloqueada } = await this.usuariosService.registrarIntentoFallido(usuarioId);

        // `intentosFallidosAntes` es el valor de `credencial.intentosFallidos` que YA
        // se leyó para decidir el bloqueo (línea de arriba), de antes de este UPDATE.
        // No se deriva como "nuevo - 1": `sp_Usuarios_RegistrarIntentoFallido` reinicia
        // a 1 cuando el contador venía en el máximo o el bloqueo ya venció, así que esa
        // resta daría un valor falso en ese caso. Nunca se guarda la contraseña —ni en
        // claro ni el hash— en `ValoresAnteriores`/`ValoresNuevos` (criterio 3 del #128).
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp: direccionIp ?? null,
            modulo: 'auth',
            accion: 'Intento de ingreso fallido',
            tipoOperacion: 'UPDATE',
            tablaAfectada: 'Usuarios',
            registroAfectadoId: usuarioId,
            valoresAnteriores: JSON.stringify({ intentosFallidos: intentosFallidosAntes }),
            valoresNuevos: JSON.stringify({ intentosFallidos }),
            descripcion: `Contraseña incorrecta. Intentos fallidos consecutivos: ${intentosFallidos}.`
        });

        if (bloqueada) {
            await this.bitacoras.registrar({
                usuarioId,
                direccionIp: direccionIp ?? null,
                modulo: 'auth',
                accion: 'Cuenta bloqueada',
                tipoOperacion: 'UPDATE',
                tablaAfectada: 'Usuarios',
                registroAfectadoId: usuarioId,
                valoresAnteriores: JSON.stringify({ bloqueadoHasta: null }),
                valoresNuevos: JSON.stringify({ intentosFallidos }),
                descripcion: `La cuenta quedó bloqueada por ${intentosFallidos} intentos fallidos consecutivos.`
            });
        }

        return bloqueada ? MENSAJE_CUENTA_BLOQUEADA : MENSAJE_CREDENCIALES;
    }

    /**
     * Los roles activos del usuario. Un rol desactivado no se devuelve — tampoco aporta
     * permisos, porque `sp_Permisos_ListarPorUsuario` filtra por `Roles.Estado`.
     *
     * Quedarse sin ningún rol activo deja al usuario sin sesión, no con permisos viejos.
     * Con varios roles alcanza que uno siga activo (criterio 3 de la #24).
     */
    private async rolesDelUsuario(rolesIds: number[]): Promise<RolRespuesta[]> {
        const encontrados = await Promise.all(rolesIds.map((rolId) => this.rolesService.obtener(rolId).catch(() => null)));
        const activos = encontrados.filter((rol): rol is RolRespuesta => Boolean(rol?.activo));

        if (activos.length === 0) {
            throw new UnauthorizedException('Los roles asignados no están disponibles. Contactá a un administrador.');
        }

        return activos;
    }
}
