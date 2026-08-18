/* Entidades del dominio. Se mapearán 1:1 con las tablas de SQL Server en la fase de API. */

export interface Rol {
    id: number;
    nombre: string;
    descripcion: string;
    /**
     * Claves del catálogo otorgadas al rol (`Permisos.Nombre`), tal cual salen de
     * `PermisosXRoles`: `['usuarios/consultar', 'citas/cancelar']`.
     * Ver `data/permisos.ts`.
     */
    permisos: string[];
    activo: boolean;
}

/** Tabla `Permisos`: el catálogo de acciones que un rol puede tener otorgadas. */
export interface Permiso {
    id: number;
    /** Clave con formato `modulo/accion`, ej. `usuarios/modificar`. */
    nombre: string;
    descripcion: string;
    modulo: string;
    activo: boolean;
}

export type PermisoNuevo = Omit<Permiso, 'id'>;

/** Filtros del listado de permisos. Los resuelve `sp_Permisos_Listar` en la base. */
export interface ConsultaPermisos {
    busqueda?: string;
    pagina?: number;
    tamanioPagina?: number;
    orden?: string;
}

/** Página devuelta por `GET /api/permisos`: la grilla pagina contra el servidor. */
export interface PaginaDePermisos {
    items: Permiso[];
    total: number;
    pagina: number;
    tamanioPagina: number;
}

/** Tabla `Empleados`. El nombre de una persona usuaria vive acá, no en `Usuarios`. */
export interface Empleado {
    id: number;
    identificacion: string;
    nombre: string;
    correo?: string | null;
    telefono?: string | null;
    puesto?: string | null;
    activo: boolean;
}

export interface Usuario {
    id: number;
    usuario: string;
    /**
     * Sólo lectura: `Usuarios` no tiene columna de nombre, la API lo resuelve desde
     * `Empleados.Nombre`. Se elige el empleado, no se escribe el nombre.
     */
    nombre: string;
    correo: string;
    /**
     * Opcional porque la API **nunca la devuelve**: la columna se guarda hasheada
     * con bcrypt y está marcada `select: false`. Sólo viaja del cliente al servidor.
     * El mock de `localStorage` sí la conserva en claro, a propósito.
     */
    contrasenia?: string;
    /** `Usuarios.EmpleadoID` es NOT NULL: no hay usuario sin empleado. */
    empleadoId: number;
    rolId: number;
    activo: boolean;
}

/**
 * Payload de alta: el id lo asigna el almacenamiento, la contraseña es obligatoria y
 * `nombre` no viaja porque lo determina el empleado elegido.
 */
export type UsuarioNuevo = Omit<Usuario, 'id' | 'contrasenia' | 'nombre'> & { contrasenia: string };
export type RolNuevo = Omit<Rol, 'id'>;

/** Usuario con el rol ya resuelto, para las grillas. */
export interface UsuarioConRol extends Usuario {
    rol?: Rol;
}
