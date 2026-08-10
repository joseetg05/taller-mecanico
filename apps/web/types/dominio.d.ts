/* Entidades del dominio. Se mapearán 1:1 con las tablas de SQL Server en la fase de API. */

export interface Rol {
    id: number;
    nombre: string;
    descripcion: string;
    /** Pantallas permitidas, en un solo campo separado por coma. Ver `data/pantallas.ts`. */
    pantallas: string;
    activo: boolean;
}

export interface Usuario {
    id: number;
    usuario: string;
    nombre: string;
    correo: string;
    /** Sólo mock. En la API se guarda como hash + sal (bcrypt/argon2) y nunca se devuelve. */
    contrasenia: string;
    rolId: number;
    activo: boolean;
}

/** Payload de alta: el id lo asigna el almacenamiento. */
export type UsuarioNuevo = Omit<Usuario, 'id'>;
export type RolNuevo = Omit<Rol, 'id'>;

/** Usuario con el rol ya resuelto, para las grillas. */
export interface UsuarioConRol extends Usuario {
    rol?: Rol;
}
