import { Cliente, ClienteNuevo, ConsultaPermisos, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolNuevo, Usuario, UsuarioNuevo } from '@/types';

/**
 * Contrato que consumen los componentes. Hoy lo implementa el mock de `localStorage`
 * y mañana la API NestJS: mientras la interfaz no cambie, las pantallas no se tocan.
 * Todo es async desde ya, justamente para que ese reemplazo sea transparente.
 */
export interface UsuariosService {
    listar(): Promise<Usuario[]>;
    obtener(id: number): Promise<Usuario | null>;
    crear(datos: UsuarioNuevo): Promise<Usuario>;
    actualizar(id: number, cambios: Partial<UsuarioNuevo>): Promise<Usuario>;
    cambiarEstado(id: number, activo: boolean): Promise<Usuario>;
    eliminar(id: number): Promise<void>;
    /**
     * Cambio de la contraseña propia (#28, SEG-03). No es administración: cambia la
     * contraseña del usuario de la sesión y sólo si la actual coincide.
     *
     * Contra la API el `id` se ignora — el servidor lo toma de la cookie `httpOnly` y
     * jamás del cuerpo, o cualquiera cambiaría la contraseña de otro. Se pide igual
     * porque el mock no tiene servidor que recuerde quién es quién.
     */
    cambiarContraseniaPropia(id: number, contraseniaActual: string, contraseniaNueva: string): Promise<void>;
    /**
     * Restablecimiento administrativo (#29, SEG-04): reemplaza la contraseña de otro
     * usuario por una temporal, sin conocer la actual. Pide el permiso
     * `usuarios/modificar`.
     *
     * La temporal viene en la respuesta y es la **única** vez que existe en claro: no
     * se guarda en ningún lado y no hay forma de volver a leerla. Si se pierde, se
     * restablece otra vez.
     */
    restablecerContrasenia(id: number): Promise<ContraseniaTemporal>;
}

/** Lo que devuelve un restablecimiento (#29). Se muestra una sola vez. */
export interface ContraseniaTemporal {
    contraseniaTemporal: string;
}

/**
 * Sólo lectura: alimenta el desplegable de empleados en la pantalla de usuarios.
 * `Usuarios.EmpleadoID` es NOT NULL y el nombre de la persona sale de `Empleados.Nombre`.
 */
export interface EmpleadosService {
    listar(): Promise<Empleado[]>;
    obtener(id: number): Promise<Empleado | null>;
}

export interface RolesService {
    listar(): Promise<Rol[]>;
    obtener(id: number): Promise<Rol | null>;
    crear(datos: RolNuevo): Promise<Rol>;
    /**
     * Los datos del rol. **No** el estado: desde la #36 `activo` tiene su propio método,
     * porque la API lo pasó a `PATCH /roles/:id/estado` → `sp_Roles_CambiarEstado` y el
     * PATCH general responde 400 si le llega.
     */
    actualizar(id: number, cambios: Partial<Omit<RolNuevo, 'activo'>>): Promise<Rol>;
    /** Activar o desactivar (#36). Desactivar un rol propio lo rechaza la API. */
    cambiarEstado(id: number, activo: boolean): Promise<Rol>;
    eliminar(id: number): Promise<void>;
}

/**
 * Catálogo de permisos (#22). `listar` devuelve una página, no la lista completa:
 * la búsqueda, el orden y la paginación se resuelven en la base (RF-078).
 */
export interface PermisosService {
    listar(consulta?: ConsultaPermisos): Promise<PaginaDePermisos>;
    obtener(id: number): Promise<Permiso | null>;
    crear(datos: PermisoNuevo): Promise<Permiso>;
    actualizar(id: number, cambios: Partial<PermisoNuevo>): Promise<Permiso>;
    eliminar(id: number): Promise<void>;
}

/**
 * Clientes (#40 a #43). Mismo reparto que roles: los datos van por `actualizar` y el
 * estado por su propio método, porque la API los separó en dos endpoints y el PATCH
 * general responde 400 si le llega `activo`.
 */
export interface ClientesService {
    listar(): Promise<Cliente[]>;
    obtener(id: number): Promise<Cliente | null>;
    crear(datos: ClienteNuevo): Promise<Cliente>;
}

/** Error de negocio esperable (nombre duplicado, rol en uso). Se muestra al usuario tal cual. */
export class ErrorDeNegocio extends Error {
    constructor(mensaje: string) {
        super(mensaje);
        this.name = 'ErrorDeNegocio';
    }
}
