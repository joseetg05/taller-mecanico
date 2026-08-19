import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Usuario } from './usuario.entity';
import { Rol } from '../roles/rol.entity';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';

const VUELTAS_DE_SAL = 10;

/** Largo del prefijo `$2a$10$<22 chars de sal>` que bcrypt antepone al hash. */
const LARGO_SAL_BCRYPT = 29;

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
}

/** Fila de `Usuarios` tal cual la devuelven los procedimientos. */
interface FilaUsuario {
    UsuarioID: number;
    NombreUsuario: string;
    Correo: string | null;
    EmpleadoID: number;
    Estado: boolean;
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
 * UPDATE ni DELETE. El repositorio queda para las lecturas.
 *
 * Eso no es un lujo: `usuarios.save(usuario)` con `usuario.roles` cargado hace que
 * TypeORM sincronice `RolesXUsuarios` por su cuenta, así que mientras hubiera un
 * `save()` la relación la seguía escribiendo el ORM aunque el procedimiento existiera.
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class UsuariosService {
    constructor(
        @InjectRepository(Usuario) private readonly usuarios: Repository<Usuario>,
        @InjectRepository(Rol) private readonly roles: Repository<Rol>,
        private readonly dataSource: DataSource
    ) {}

    private aRespuesta(usuario: Usuario, roles: RolAsignado[]): UsuarioRespuesta {
        return {
            id: usuario.id,
            usuario: usuario.usuario,
            nombre: usuario.empleado?.nombre ?? '',
            correo: usuario.correo ?? '',
            empleadoId: usuario.empleadoId,
            roles,
            activo: usuario.activo
        };
    }

    /** Los roles asignados, siempre por el procedimiento (criterio 6). */
    private async rolesDelUsuario(id: number): Promise<RolAsignado[]> {
        const filas: FilaRol[] = await this.ejecutar('EXEC sp_RolesXUsuarios_ListarPorUsuario @0', [id]);

        return filas.map((fila) => ({ id: fila.RolID, nombre: fila.Nombre }));
    }

    /** La contraseña no se devuelve nunca: la columna es `select: false`. */
    async listar(): Promise<UsuarioRespuesta[]> {
        // Una sola consulta con la relación resuelta: N usuarios no son N+1 lecturas.
        const usuarios = await this.usuarios.find({ relations: { empleado: true, roles: true }, order: { id: 'ASC' } });

        return usuarios.map((usuario) => this.aRespuesta(usuario, this.aRolesAsignados(usuario)));
    }

    async obtener(id: number): Promise<UsuarioRespuesta> {
        const usuario = await this.buscar(id);

        return this.aRespuesta(usuario, await this.rolesDelUsuario(id));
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
        await this.buscar(id);

        if (cambios.rolesIds !== undefined) {
            await this.validarRolesActivos(cambios.rolesIds);
        }

        // Omitir la contraseña deja la actual; mandarla vacía sería un error del cliente.
        const credencial = cambios.contrasenia ? await this.hashear(cambios.contrasenia) : null;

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
            ]
        );

        return this.obtener(id);
    }

    /** Alta y baja lógica. Su propio SP: el endpoint de desactivar no toca nada más. */
    async cambiarEstado(id: number, activo: boolean): Promise<UsuarioRespuesta> {
        await this.buscar(id);
        await this.ejecutar('EXEC sp_Usuarios_CambiarEstado @0, @1', [id, activo]);

        return this.obtener(id);
    }

    /** El SP borra el usuario y sus filas de `RolesXUsuarios` en una transacción. */
    async eliminar(id: number): Promise<void> {
        await this.buscar(id);

        await this.ejecutar('EXEC sp_Usuarios_Eliminar @0', [id]);
    }

    /** Devuelve el usuario CON el hash y sus roles. Sólo para el módulo de autenticación. */
    buscarPorNombreConContrasenia(nombreUsuario: string): Promise<Usuario | null> {
        return this.usuarios
            .createQueryBuilder('usuario')
            .addSelect('usuario.contrasenia')
            .leftJoinAndSelect('usuario.empleado', 'empleado')
            .leftJoinAndSelect('usuario.roles', 'rol')
            .where('LOWER(usuario.usuario) = LOWER(:nombre)', { nombre: nombreUsuario.trim() })
            .getOne();
    }

    /** Deja constancia del ingreso y reinicia el contador de intentos fallidos. */
    async registrarAcceso(id: number): Promise<void> {
        await this.ejecutar('EXEC sp_Usuarios_RegistrarAcceso @0', [id]);
    }

    /**
     * Respuesta pública a partir de la entidad ya cargada, sin volver a la base. La usa
     * el login, que necesita el hash y por eso trae la entidad completa.
     */
    aRespuestaPublica(usuario: Usuario): UsuarioRespuesta {
        return this.aRespuesta(usuario, this.aRolesAsignados(usuario));
    }

    /** Los roles de una entidad ya cargada, en el mismo orden que devuelve el SP. */
    private aRolesAsignados(usuario: Usuario): RolAsignado[] {
        return (usuario.roles ?? [])
            .map((rol) => ({ id: rol.id, nombre: rol.nombre }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre));
    }

    private async buscar(id: number): Promise<Usuario> {
        const usuario = await this.usuarios.findOne({ where: { id }, relations: { empleado: true } });

        if (!usuario) {
            throw new NotFoundException('El usuario no existe.');
        }

        return usuario;
    }

    /** bcrypt lleva la sal dentro del hash; `Usuarios.Sal` es NOT NULL, así que se guarda ese prefijo. */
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
    private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero, message } = error as { number?: number; message?: string };

            if (numero === 50202) {
                throw new NotFoundException('El usuario no existe.');
            }

            if (numero === 50203) {
                throw new ConflictException('Ya existe un usuario con ese nombre.');
            }

            if (numero === 50204) {
                throw new BadRequestException('Debe completar los campos obligatorios.');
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
