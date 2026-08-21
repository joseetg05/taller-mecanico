import { CatalogosDeVehiculos, Vehiculo, VehiculoNuevo } from '@/types';
import { CambiosDeVehiculo, ErrorDeNegocio, VehiculosService } from '../contratos';
import { demora, escribirVehiculos, leerClientes, leerVehiculos, siguienteId } from './almacen';
import { diagnosticosDelVehiculo, kilometrajesDelVehiculo, ordenesDelVehiculo } from '../../data/historial-vehiculo';
import { CATALOGOS_DE_VEHICULOS, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CLIENTE_INVALIDO, MENSAJE_PLACA_O_VIN_REPETIDO, MENSAJE_VEHICULO_CON_INFORMACION, MENSAJE_VEHICULO_INEXISTENTE, nombreDeCatalogo } from '../../data/vehiculos';

const normalizar = (texto: string) => texto.trim().toLowerCase();

/** Una cadena vacía es un campo sin llenar: `null`, igual que el `NULLIF` del procedimiento. */
const opcional = (valor: string | null | undefined): string | null => {
    const limpio = (valor ?? '').trim();

    return limpio === '' ? null : limpio;
};

/**
 * Las mismas reglas que `sp_Vehiculos_Insertar`, y **el mock no es más permisivo**: si lo
 * fuera, un flujo que anda contra `localStorage` fallaría contra HTTP y el criterio 4 no se
 * podría ver sin base.
 */
export function validarObligatorios(datos: Partial<VehiculoNuevo>): void {
    const faltante =
        !datos.clienteId ||
        !datos.placa?.trim() ||
        !datos.marcaId ||
        !datos.modeloId ||
        !datos.tipoVehiculoId ||
        !datos.tipoCombustibleId ||
        !datos.categoriaVehiculoId;

    if (faltante) {
        throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
    }
}

/**
 * Criterio 4 del #44, sin distinguir mayúsculas. `idAExcluir` es para la edición (#45): la
 * unicidad se impone en las dos operaciones, o el agujero queda abierto por el otro lado.
 *
 * **El VIN se compara sólo si viene**: es opcional, y dos vehículos sin VIN no son un
 * duplicado. Sin ese `if`, el segundo sin VIN se rechazaría contra el primero.
 */
export function validarPlacaYVinLibres(vehiculos: Vehiculo[], placa: string, vin: string | null, idAExcluir?: number): void {
    const otros = vehiculos.filter((vehiculo) => vehiculo.id !== idAExcluir);

    if (otros.some((vehiculo) => normalizar(vehiculo.placa) === normalizar(placa))) {
        throw new ErrorDeNegocio(MENSAJE_PLACA_O_VIN_REPETIDO);
    }

    if (vin && otros.some((vehiculo) => vehiculo.vin && normalizar(vehiculo.vin) === normalizar(vin))) {
        throw new ErrorDeNegocio(MENSAJE_PLACA_O_VIN_REPETIDO);
    }
}

/**
 * El 50404 del procedimiento: un vehículo no se registra a un cliente **inactivo**. Es la
 * regla que el #41 dejó escrita —un cliente desactivado no se ofrece para operaciones
 * nuevas— y el mock la replica para no quedar más permisivo que la API.
 */
export function validarCliente(clienteId: number): string {
    const cliente = leerClientes().find((item) => item.id === clienteId);

    if (!cliente || !cliente.activo) {
        throw new ErrorDeNegocio(MENSAJE_CLIENTE_INVALIDO);
    }

    return cliente.nombre;
}

/** El texto de los cinco catálogos, que contra la API resuelven los `JOIN`. */
function conCatalogos(datos: VehiculoNuevo, clienteNombre: string, id: number, fecha: string | null): Vehiculo {
    return {
        id,
        clienteId: datos.clienteId,
        clienteNombre,
        placa: datos.placa.trim(),
        vin: opcional(datos.vin),
        marcaId: datos.marcaId,
        marca: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.marcas, datos.marcaId),
        modeloId: datos.modeloId,
        modelo: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.modelos, datos.modeloId),
        anio: datos.anio ?? null,
        tipoVehiculoId: datos.tipoVehiculoId,
        tipoVehiculo: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.tipos, datos.tipoVehiculoId),
        tipoCombustibleId: datos.tipoCombustibleId,
        tipoCombustible: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.combustibles, datos.tipoCombustibleId),
        categoriaVehiculoId: datos.categoriaVehiculoId,
        categoriaVehiculo: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.categorias, datos.categoriaVehiculoId),
        color: opcional(datos.color),
        cilindraje: opcional(datos.cilindraje),
        kilometrajeActual: datos.kilometrajeActual ?? null,
        observaciones: opcional(datos.observaciones),
        activo: datos.activo ?? true,
        fechaIngresoRegistro: fecha
    };
}

export const vehiculosLocal: VehiculosService = {
    async listar(clienteId) {
        const vehiculos = leerVehiculos();

        // Sin filtrar por estado: los inactivos siguen visibles con su tag.
        return demora(clienteId ? vehiculos.filter((vehiculo) => vehiculo.clienteId === clienteId) : vehiculos);
    },

    async obtener(id) {
        return demora(leerVehiculos().find((vehiculo) => vehiculo.id === id) ?? null);
    },

    /**
     * Los cinco desplegables. En el mock los catálogos son de sólo lectura y todos activos
     * —los administra el #48—, así que el `vehiculoId` del `∪ { el ya asignado }` no cambia
     * nada todavía; el parámetro está para que la firma sea la misma en los dos modos.
     */
    async listarCatalogos() {
        return demora(CATALOGOS_DE_VEHICULOS);
    },

    async crear(datos: VehiculoNuevo) {
        const vehiculos = leerVehiculos();

        validarObligatorios(datos);
        const clienteNombre = validarCliente(datos.clienteId);
        validarPlacaYVinLibres(vehiculos, datos.placa, opcional(datos.vin));

        // La fecha la pone la base contra la API; acá se sella al guardar, que es el equivalente.
        const nuevo = conCatalogos(datos, clienteNombre, siguienteId(vehiculos), new Date().toISOString());

        escribirVehiculos([...vehiculos, nuevo]);

        return demora(nuevo);
    },

    /**
     * Criterio 1 del #45, con las mismas reglas que `sp_Vehiculos_Actualizar`.
     *
     * Tres comportamientos distintos según el tipo del campo, y los tres son deliberados:
     *
     * - **texto opcional**: `undefined` conserva, `''` **borra**;
     * - **numérico**: `undefined` conserva, `null` **borra** (no hay cadena vacía de un `int`);
     * - **la placa**: obligatoria, así que `''` no la borra — conserva la que había, igual que
     *   hace el procedimiento.
     *
     * Placa y VIN se validan también acá excluyendo al propio vehículo, o el mock queda más
     * permisivo que la API y el agujero que el #44 cerró en el alta sigue abierto por la
     * edición.
     */
    async actualizar(id, cambios: CambiosDeVehiculo) {
        const vehiculos = leerVehiculos();
        const actual = vehiculos.find((vehiculo) => vehiculo.id === id);

        if (!actual) {
            throw vehiculoInexistente();
        }

        /** `undefined` conserva; cualquier otra cosa —incluida `''`— se aplica. */
        const texto = (nuevo: string | null | undefined, previo: string | null): string | null => (nuevo === undefined ? previo : opcional(nuevo));

        /** `undefined` conserva; `null` borra. */
        const numero = (nuevo: number | null | undefined, previo: number | null): number | null => (nuevo === undefined ? previo : nuevo);

        const clienteId = cambios.clienteId ?? actual.clienteId;
        // Si cambia de cliente, el nuevo también tiene que estar activo.
        const clienteNombre = cambios.clienteId ? validarCliente(cambios.clienteId) : actual.clienteNombre;

        const marcaId = cambios.marcaId ?? actual.marcaId;
        const modeloId = cambios.modeloId ?? actual.modeloId;

        /*
         * El par marca/modelo se valida **completo**, contra lo que quede después del cambio:
         * si sólo viaja la marca, el modelo a comparar es el que ya está. Sin esto, cambiar de
         * marca sin cambiar de modelo dejaría el par inconsistente — y contra la API el
         * procedimiento lo rechaza, así que el mock tiene que rechazarlo igual.
         */
        const modelo = CATALOGOS_DE_VEHICULOS.modelos.find((item) => item.id === modeloId);

        if (modelo && modelo.marcaId !== marcaId) {
            throw new ErrorDeNegocio('El modelo seleccionado no corresponde a la marca elegida.');
        }

        const placa = cambios.placa?.trim() || actual.placa;
        const vin = texto(cambios.vin, actual.vin);

        validarPlacaYVinLibres(vehiculos, placa, vin, id);

        const fusionado: Vehiculo = {
            ...actual,
            clienteId,
            clienteNombre,
            placa,
            vin,
            marcaId,
            marca: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.marcas, marcaId),
            modeloId,
            modelo: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.modelos, modeloId),
            anio: numero(cambios.anio, actual.anio),
            tipoVehiculoId: cambios.tipoVehiculoId ?? actual.tipoVehiculoId,
            tipoVehiculo: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.tipos, cambios.tipoVehiculoId ?? actual.tipoVehiculoId),
            tipoCombustibleId: cambios.tipoCombustibleId ?? actual.tipoCombustibleId,
            tipoCombustible: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.combustibles, cambios.tipoCombustibleId ?? actual.tipoCombustibleId),
            categoriaVehiculoId: cambios.categoriaVehiculoId ?? actual.categoriaVehiculoId,
            categoriaVehiculo: nombreDeCatalogo(CATALOGOS_DE_VEHICULOS.categorias, cambios.categoriaVehiculoId ?? actual.categoriaVehiculoId),
            color: texto(cambios.color, actual.color),
            cilindraje: texto(cambios.cilindraje, actual.cilindraje),
            kilometrajeActual: numero(cambios.kilometrajeActual, actual.kilometrajeActual),
            observaciones: texto(cambios.observaciones, actual.observaciones)
        };

        escribirVehiculos(vehiculos.map((vehiculo) => (vehiculo.id === id ? fusionado : vehiculo)));

        return demora(fusionado);
    },

    /**
     * Criterio 2 del #45. Sólo el estado, igual que `sp_Vehiculos_CambiarEstado`: acá el único
     * rechazo posible es que no exista — un vehículo no tiene sesión.
     */
    async cambiarEstado(id, activo) {
        const vehiculos = leerVehiculos();
        const actual = vehiculos.find((vehiculo) => vehiculo.id === id);

        if (!actual) {
            throw vehiculoInexistente();
        }

        const cambiado: Vehiculo = { ...actual, activo };

        escribirVehiculos(vehiculos.map((vehiculo) => (vehiculo.id === id ? cambiado : vehiculo)));

        return demora(cambiado);
    },

    /**
     * Criterio 4 del #45. Contra la API esto lo cuenta `sp_Vehiculos_Eliminar` sobre las
     * cuatro tablas que referencian a `Vehiculos`; en `localStorage` ninguna de esas cuatro
     * existe todavía —citas es el #49, recepciones el #53, órdenes el #65—, así que la regla se
     * simula con la semilla, igual que hizo el #41 con clientes.
     *
     * **El mock no es más permisivo**: los vehículos sembrados se comportan como los que tienen
     * historial, y los que se crean desde la pantalla se pueden borrar. Cuando existan esos
     * módulos, `tieneInformacionAsociada` pasa a contar sobre sus almacenes.
     */
    async eliminar(id) {
        const vehiculos = leerVehiculos();

        if (!vehiculos.some((vehiculo) => vehiculo.id === id)) {
            throw vehiculoInexistente();
        }

        if (tieneInformacionAsociada(id)) {
            throw new ErrorDeNegocio(MENSAJE_VEHICULO_CON_INFORMACION);
        }

        escribirVehiculos(vehiculos.filter((vehiculo) => vehiculo.id !== id));

        await demora(undefined);
    },

    /**
     * Historial (#47). Sale de `data/historial-vehiculo.ts`, con la misma forma que el fixture
     * de la API, y **verifica que el vehículo exista primero**: contra la API el 404 lo lanza
     * el `THROW 50403` del procedimiento, y devolver un historial vacío en vez de fallar
     * dejaría el mock más permisivo.
     *
     * Lo que el mock **no** puede replicar es el 403 por falta de `ordenes/consultar`: eso lo
     * resuelve el guard de la API.
     */
    async listarHistorial(id) {
        const vehiculo = leerVehiculos().find((item) => item.id === id);

        if (!vehiculo) {
            throw vehiculoInexistente();
        }

        return demora({
            ordenes: ordenesDelVehiculo(id),
            diagnosticos: diagnosticosDelVehiculo(id),
            kilometrajes: kilometrajesDelVehiculo(id),
            kilometrajeActual: vehiculo.kilometrajeActual
        });
    }
};

/**
 * Los vehículos de la semilla, que en la base tendrían órdenes o recepciones. Es la
 * sustitución honesta de las cuatro consultas del procedimiento mientras los módulos que las
 * llenan no existen.
 */
const IDS_CON_HISTORIAL_SEMBRADO = [1, 2];

const tieneInformacionAsociada = (id: number): boolean => IDS_CON_HISTORIAL_SEMBRADO.includes(id);

/** El 50403 del procedimiento, para que la edición y el estado (#45) lo compartan. */
export const vehiculoInexistente = () => new ErrorDeNegocio(MENSAJE_VEHICULO_INEXISTENTE);
