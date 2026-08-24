import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Tabla `Vehiculos` del schema oficial (`sql/01_TallerMecanico_Schema.sql`).
 *
 * Las propiedades van en español del dominio y el nombre real de la columna se declara
 * aparte, igual que en `Cliente` y `Empleado`.
 *
 * La entidad existe para que TypeORM tenga la metadata de la tabla. **No se usa para
 * leer ni para escribir**: todo pasa por los procedimientos de
 * `sql/procedimientos/vehiculos.sql`, que además resuelven el texto de los cinco
 * catálogos con sus `JOIN` — algo que el repositorio haría con una consulta por fila.
 */
@Entity({ name: 'Vehiculos' })
export class Vehiculo {
    @PrimaryGeneratedColumn({ name: 'VehiculoID' })
    id: number;

    @Column({ name: 'ClienteID', type: 'int' })
    clienteId: number;

    @Column({ name: 'Placa', type: 'varchar', length: 20 })
    placa: string;

    /** Opcional en la tabla. Dos vehículos sin VIN **no** son un duplicado (#44, §2.b). */
    @Column({ name: 'VIN', type: 'varchar', length: 50, nullable: true })
    vin: string | null;

    @Column({ name: 'MarcaID', type: 'int' })
    marcaId: number;

    @Column({ name: 'ModeloID', type: 'int' })
    modeloId: number;

    @Column({ name: 'Anio', type: 'int', nullable: true })
    anio: number | null;

    @Column({ name: 'TipoVehiculoID', type: 'int' })
    tipoVehiculoId: number;

    @Column({ name: 'TipoCombustibleID', type: 'int' })
    tipoCombustibleId: number;

    /** La columna se llama así, pero la PK de `CategoriasVehiculos` es `CategoriaVehiculoID`. */
    @Column({ name: 'CategoriaVehiculoID', type: 'int' })
    categoriaVehiculoId: number;

    @Column({ name: 'Color', type: 'varchar', length: 30, nullable: true })
    color: string | null;

    /** `varchar` y no número: en la tabla es texto ('1.8L', '2000cc'). */
    @Column({ name: 'Cilindraje', type: 'varchar', length: 20, nullable: true })
    cilindraje: string | null;

    @Column({ name: 'KilometrajeActual', type: 'int', nullable: true })
    kilometrajeActual: number | null;

    @Column({ name: 'Observaciones', type: 'varchar', length: 500, nullable: true })
    observaciones: string | null;

    /** La pone el DEFAULT de la tabla, no la API. Sólo lectura. */
    @Column({ name: 'FechaIngresoRegistro', type: 'datetime2' })
    fechaIngresoRegistro: Date;

    @Column({ name: 'Estado', type: 'bit', default: true })
    activo: boolean;
}
