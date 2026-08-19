import { ConsultaPermisos, Empleado, PaginaDePermisos, Permiso, PermisoNuevo, Rol, RolNuevo, Usuario, UsuarioNuevo } from '@/types';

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
    actualizar(id: number, cambios: Partial<RolNuevo>): Promise<Rol>;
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

/** Error de negocio esperable (nombre duplicado, rol en uso). Se muestra al usuario tal cual. */
export class ErrorDeNegocio extends Error {
    constructor(mensaje: string) {
        super(mensaje);
        this.name = 'ErrorDeNegocio';
    }
}
