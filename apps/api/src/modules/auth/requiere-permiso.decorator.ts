import { SetMetadata } from '@nestjs/common';

export const CLAVE_PERMISO_REQUERIDO = 'permisoRequerido';

/**
 * Declara el permiso del catálogo (`Permisos.Nombre`) que exige un endpoint:
 *
 *     @RequierePermiso('usuarios/modificar')
 *     @Patch(':id')
 *     actualizar(...) {}
 *
 * El guard es global, así que un endpoint SIN este decorador igual exige sesión
 * válida: simplemente no pide además un permiso puntual. Nunca queda abierto.
 */
export const RequierePermiso = (permiso: string) => SetMetadata(CLAVE_PERMISO_REQUERIDO, permiso);
