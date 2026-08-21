import { CatalogosDeVehiculos, Vehiculo, VehiculoNuevo } from '@/types';
import { ErrorDeNegocio, VehiculosService } from '../contratos';
import { demora, escribirVehiculos, leerClientes, leerVehiculos, siguienteId } from './almacen';
import { CATALOGOS_DE_VEHICULOS, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CLIENTE_INVALIDO, MENSAJE_PLACA_O_VIN_REPETIDO, MENSAJE_VEHICULO_INEXISTENTE, nombreDeCatalogo } from '../../data/vehiculos';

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
    }
};

/** El 50403 del procedimiento, para que la edición y el estado (#45) lo compartan. */
export const vehiculoInexistente = () => new ErrorDeNegocio(MENSAJE_VEHICULO_INEXISTENTE);
