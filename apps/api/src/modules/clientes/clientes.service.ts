import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Cliente } from './cliente.entity';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CLIENTE_CON_INFORMACION, MENSAJE_CLIENTE_INEXISTENTE, MENSAJE_IDENTIFICACION_REPETIDA, MENSAJE_TIPO_INVALIDO } from './mensajes';

/** Forma que consume el front. Es la misma para todas las operaciones del módulo. */
export interface ClienteRespuesta {
    id: number;
    /** `'Fisico'` o `'Juridico'`, sin tilde: es el valor de la base, no la etiqueta. */
    tipoCliente: string;
    identificacion: string;
    nombre: string;
    telefono: string | null;
    correo: string | null;
    direccion: string | null;
    activo: boolean;
    /** ISO 8601 con `Z`. La pone la base con su DEFAULT; la API nunca la escribe. */
    fechaRegistro: string | null;
}

/** Fila de `Clientes` tal cual la devuelven los procedimientos. */
interface FilaCliente {
    ClienteID: number;
    TipoCliente: string;
    Identificacion: string;
    Nombre: string;
    Telefono: string | null;
    Correo: string | null;
    Direccion: string | null;
    Estado: boolean;
    FechaRegistro: Date | null;
}

/**
 * El texto que redactó el `THROW` del procedimiento, para los errores cuyo mensaje es el
 * útil. Mismo motivo que en `RolesService`: TypeORM prefija `'Error: '` cuando el `THROW`
 * viene del procedimiento invocado directamente.
 */
function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/**
 * Toda escritura sobre `Clientes` pasa por los procedimientos de
 * `sql/procedimientos/clientes.sql` (criterio 6 de la #40): el ORM no emite INSERT,
 * UPDATE ni DELETE.
 *
 * Las lecturas todavía van por el repositorio. Es deliberado y transitorio: el criterio 6
 * de la #40 sólo nombra `sp_Clientes_Insertar`, y la #42 —que es el tiquete de consulta—
 * las pasa a `sp_Clientes_Listar` junto con `obtener()`, para que las dos lecturas del
 * módulo tengan un solo criterio. Es el mismo camino que recorrieron usuarios (#34) y
 * roles (#37).
 *
 * Los valores viajan siempre como parámetros de `query`, nunca interpolados.
 */
@Injectable()
export class ClientesService {
    constructor(
        @InjectRepository(Cliente) private readonly clientes: Repository<Cliente>,
        private readonly dataSource: DataSource
    ) {}

    /** De la entidad —o de la fila del procedimiento— a lo que consume el front. */
    private aRespuesta(cliente: Cliente): ClienteRespuesta {
        return {
            id: cliente.id,
            tipoCliente: cliente.tipoCliente,
            identificacion: cliente.identificacion,
            nombre: cliente.nombre,
            telefono: cliente.telefono ?? null,
            correo: cliente.correo ?? null,
            direccion: cliente.direccion ?? null,
            activo: Boolean(cliente.activo),
            fechaRegistro: cliente.fechaRegistro ? new Date(cliente.fechaRegistro).toISOString() : null
        };
    }

    private deFila(fila: FilaCliente): ClienteRespuesta {
        return {
            id: fila.ClienteID,
            tipoCliente: fila.TipoCliente,
            identificacion: fila.Identificacion,
            nombre: fila.Nombre,
            telefono: fila.Telefono,
            correo: fila.Correo,
            direccion: fila.Direccion,
            activo: Boolean(fila.Estado),
            fechaRegistro: fila.FechaRegistro ? new Date(fila.FechaRegistro).toISOString() : null
        };
    }

    /**
     * La lista completa. **No filtra por estado**: un cliente desactivado sigue visible
     * en la grilla con su tag, porque desactivar no es borrar y su historial se conserva
     * (criterio 3 de la #41). Los selectores de cliente de las pantallas futuras sí deben
     * ofrecer sólo activos — ver `docs/CONTEXTO-DESARROLLO.md`.
     */
    async listar(): Promise<ClienteRespuesta[]> {
        const clientes = await this.clientes.find({ order: { id: 'ASC' } });

        return clientes.map((cliente) => this.aRespuesta(cliente));
    }

    async obtener(id: number): Promise<ClienteRespuesta> {
        const cliente = await this.clientes.findOne({ where: { id } });

        if (!cliente) {
            throw new NotFoundException(MENSAJE_CLIENTE_INEXISTENTE);
        }

        return this.aRespuesta(cliente);
    }

    /**
     * Alta por `sp_Clientes_Insertar` (criterio 6 de la #40).
     *
     * El procedimiento devuelve la fila creada, así que no hace falta una segunda
     * lectura. `FechaRegistro` no viaja: la pone la base.
     */
    async crear(datos: CrearClienteDto): Promise<ClienteRespuesta> {
        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_Insertar @0, @1, @2, @3, @4, @5, @6', [
            datos.tipoCliente,
            datos.identificacion.trim(),
            datos.nombre.trim(),
            datos.telefono?.trim() || null,
            datos.correo?.trim() || null,
            datos.direccion?.trim() || null,
            datos.activo ?? true
        ]);

        return this.deFila(filas[0]);
    }

    /**
     * Edición por `sp_Clientes_Actualizar` (criterio 1 y 6 de la #41).
     *
     * Un PATCH parcial **no pisa** los campos que no viajan: el procedimiento deja como
     * está toda columna cuyo parámetro llegue en NULL. Los tres opcionales distinguen
     * «no vino» (`undefined` → NULL → se conserva) de «vino vacío» (`''` → se limpia),
     * que es la única forma de borrarle el teléfono a un cliente que ya lo tenía.
     *
     * `activo` no está en el DTO: el estado va por `cambiarEstado`.
     */
    async actualizar(id: number, cambios: ActualizarClienteDto): Promise<ClienteRespuesta> {
        const opcional = (valor: string | undefined): string | null => (valor === undefined ? null : valor.trim());

        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_Actualizar @0, @1, @2, @3, @4, @5, @6', [
            id,
            cambios.tipoCliente ?? null,
            cambios.identificacion?.trim() ?? null,
            cambios.nombre?.trim() ?? null,
            opcional(cambios.telefono),
            opcional(cambios.correo),
            opcional(cambios.direccion)
        ]);

        return this.deFila(filas[0]);
    }

    /**
     * Activar o desactivar, por `sp_Clientes_CambiarEstado` (criterios 2 y 6 de la #41).
     *
     * Su propio procedimiento y su propio endpoint. A diferencia de usuarios (#33) y roles
     * (#36) acá **no hay regla de «no sobre uno mismo»**: un cliente no tiene sesión, así
     * que desactivarlo no puede dejar a nadie afuera del sistema.
     *
     * Desactivar no borra: el cliente sigue en la grilla con su tag y su historial (#43)
     * se conserva completo. Lo único que cambia es que las pantallas futuras —citas,
     * recepciones, ventas y facturas— no deben ofrecerlo para operaciones nuevas.
     */
    async cambiarEstado(id: number, activo: boolean): Promise<ClienteRespuesta> {
        const filas: FilaCliente[] = await this.ejecutar('EXEC sp_Clientes_CambiarEstado @0, @1', [id, activo]);

        return this.deFila(filas[0]);
    }

    /**
     * Borrado físico, por `sp_Clientes_Eliminar` (criterio 4 de la #41).
     *
     * El procedimiento cuenta en las **siete** tablas que referencian a `Clientes` y
     * rechaza el borrado con el literal del criterio más el detalle de qué hay asociado.
     * La alternativa —desactivarlo— la ofrece la pantalla en el mismo diálogo donde da la
     * noticia.
     */
    async eliminar(id: number): Promise<void> {
        await this.ejecutar('EXEC sp_Clientes_Eliminar @0', [id]);
    }

    /**
     * Traduce los `THROW` de los procedimientos al error HTTP que corresponde. Las
     * validaciones también están en el DTO, pero el SP es la última palabra: si dos altas
     * simultáneas pasan el chequeo previo, acá se convierte en un 409 y no en un 500.
     */
    protected async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            const { number: numero } = error as { number?: number };
            const message = mensajeDelProcedimiento(error);

            if (numero === 50301) {
                throw new BadRequestException(MENSAJE_CAMPOS_OBLIGATORIOS);
            }

            if (numero === 50302) {
                throw new ConflictException(MENSAJE_IDENTIFICACION_REPETIDA);
            }

            if (numero === 50303) {
                throw new NotFoundException(MENSAJE_CLIENTE_INEXISTENTE);
            }

            if (numero === 50304) {
                throw new BadRequestException(message ?? MENSAJE_TIPO_INVALIDO);
            }

            /*
             * Criterio 4 de la #41: el mensaje del SP ya trae **qué** hay asociado —lo
             * cuenta para decidir el rechazo—, así que se pasa tal cual, igual que hace
             * `RolesService` con el 50104. Reescribirlo acá obligaría a repetir las siete
             * consultas que el procedimiento ya hizo.
             */
            if (numero === 50305) {
                throw new BadRequestException(message ?? MENSAJE_CLIENTE_CON_INFORMACION);
            }

            throw error;
        }
    }
}
