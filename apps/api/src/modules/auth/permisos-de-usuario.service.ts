import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** Fila de `sp_Permisos_ListarPorUsuario`. */
interface FilaPermiso {
    PermisoID: number;
    Nombre: string;
    Modulo: string | null;
}

/**
 * Permisos efectivos de un usuario, resueltos SIEMPRE en la base con
 * `sp_Permisos_ListarPorUsuario` (`sql/procedimientos/usuarios.sql`, criterio 6).
 *
 * No hay caché, ni en memoria ni en la sesión: el criterio 5 exige que desactivar al
 * usuario, desactivar su rol o quitarle un permiso al rol pegue en la petición
 * siguiente. El SP filtra por `Usuarios.Estado`, `Roles.Estado` y `Permisos.Estado`,
 * así que una lista vacía significa "esta sesión ya no vale".
 */
@Injectable()
export class PermisosDeUsuarioService {
    constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

    async listar(usuarioId: number): Promise<string[]> {
        const filas: FilaPermiso[] = await this.dataSource.query('EXEC sp_Permisos_ListarPorUsuario @0', [usuarioId]);

        return filas.map((fila) => fila.Nombre);
    }
}
