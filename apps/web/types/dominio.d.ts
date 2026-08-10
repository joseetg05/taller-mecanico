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
    /**
     * Opcional porque la API **nunca la devuelve**: la columna se guarda hasheada
     * con bcrypt y está marcada `select: false`. Sólo viaja del cliente al servidor.
     * El mock de `localStorage` sí la conserva en claro, a propósito.
     */
    contrasenia?: string;
    rolId: number;
    activo: boolean;
}

/** Payload de alta: el id lo asigna el almacenamiento y la contraseña es obligatoria. */
export type UsuarioNuevo = Omit<Usuario, 'id' | 'contrasenia'> & { contrasenia: string };
export type RolNuevo = Omit<Rol, 'id'>;

/** Usuario con el rol ya resuelto, para las grillas. */
export interface UsuarioConRol extends Usuario {
    rol?: Rol;
}
