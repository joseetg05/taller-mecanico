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
    /**
     * Usuarios que tienen el rol asignado (criterio 1 de la #37). Lo cuenta
     * `sp_Roles_Listar` en `RolesXUsuarios` y viaja en la misma fila; el mock lo cuenta
     * sobre los usuarios de `localStorage`.
     *
     * No es parte de `RolNuevo`: es un dato derivado, no algo que se escriba.
     */
    usuariosAsignados: number;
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

/**
 * Rol tal como viene dentro de un usuario: el id para escribir y el nombre para
 * mostrar. La API lo resuelve desde `RolesXUsuarios`, así que la grilla no tiene que
 * cruzar la lista de roles por su cuenta.
 */
export interface RolAsignado {
    id: number;
    nombre: string;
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
    /**
     * Uno o varios roles (RF-009, issue #24). Sólo lectura: para escribir se manda
     * `rolesIds` — ver `UsuarioNuevo`. La relación vive en `RolesXUsuarios`, no en una
     * columna de rol único.
     */
    roles: RolAsignado[];
    activo: boolean;
    /**
     * Último ingreso exitoso en ISO 8601 con `Z`, o `null` si nunca ingresó (issue #31).
     *
     * Sólo lectura, como `nombre`: lo sella `sp_Usuarios_RegistrarAcceso` en cada login
     * y no se escribe desde la UI — por eso queda fuera de `UsuarioNuevo`, o el
     * `whitelist` del ValidationPipe rechazaría el payload.
     */
    ultimoAcceso?: string | null;
}

/**
 * Payload de alta: el id lo asigna el almacenamiento, la contraseña es obligatoria y
 * `nombre` no viaja porque lo determina el empleado elegido.
 *
 * Los roles se escriben con sus identificadores (`rolesIds`) y se leen con el nombre
 * ya resuelto (`roles`): son dos formas distintas a propósito.
 */
export type UsuarioNuevo = Omit<Usuario, 'id' | 'contrasenia' | 'nombre' | 'roles' | 'ultimoAcceso'> & {
    contrasenia: string;
    rolesIds: number[];
};
export type RolNuevo = Omit<Rol, 'id' | 'usuariosAsignados'>;

/**
 * Tabla `Clientes` (#40). `tipoCliente` viaja **sin tilde** —`'Fisico'` o `'Juridico'`—
 * porque es lo que acepta el CHECK de la tabla; la etiqueta acentuada que ve el usuario
 * la resuelve `data/clientes.ts`.
 */
export interface Cliente {
    id: number;
    tipoCliente: TipoCliente;
    identificacion: string;
    /** Nombre de la persona o razón social: es el mismo campo para los dos tipos. */
    nombre: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    activo: boolean;
    /**
     * ISO 8601 con `Z`, o `null` si la fila no la trae. Sólo lectura: la pone la base con
     * su DEFAULT y no se escribe desde la UI — por eso queda fuera de `ClienteNuevo`, o el
     * `whitelist` del ValidationPipe rechazaría el payload.
     */
    fechaRegistro?: string | null;
}

export type TipoCliente = 'Fisico' | 'Juridico';

export type ClienteNuevo = Omit<Cliente, 'id' | 'fechaRegistro'>;
