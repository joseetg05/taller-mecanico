import { CatalogosDeCitas, Cita, CitaNueva } from '@/types';
import { CitasService, ErrorDeNegocio } from '../contratos';
import { demora, leerClientes, leerVehiculos } from './almacen';
import { CATALOGOS_DE_CITAS, CITAS_SEMILLA } from '../../data/citas-semilla';
import { ESTADO_INICIAL, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CITA_INEXISTENTE } from '../../data/citas';

/**
 * Citas en memoria del módulo. La semilla sale de `data/citas-semilla.ts`, armada con la misma
 * forma que devuelve la API.
 *
 * **El mock genera el consecutivo con la misma regla que el procedimiento** —`CIT-<año>-<4
 * dígitos>`, contador por año— para que el criterio 4 se vea igual en los dos modos. Lo que el
 * mock **no** puede replicar es la garantía contra la concurrencia: eso lo da el
 * `UPDLOCK, HOLDLOCK` de la transacción, y en un solo navegador no hay concurrencia que probar.
 */
let citas: Cita[] = CITAS_SEMILLA.map((cita) => ({ ...cita }));

/** La misma regla que `sp_Citas_Insertar`: contador por año, derivado de lo que ya existe. */
function siguienteCodigo(fechaHora: string): string {
    const anio = new Date(fechaHora).getFullYear();
    const prefijo = `CIT-${anio}-`;

    const ultimo = citas
        .filter((cita) => cita.codigo.startsWith(prefijo))
        .map((cita) => Number(cita.codigo.slice(prefijo.length)))
        .reduce((max, numero) => (Number.isFinite(numero) ? Math.max(max, numero) : max), 0);

    return `${prefijo}${String(ultimo + 1).padStart(4, '0')}`;
}

export const citasLocal: CitasService = {
    /**
     * Los mismos filtros que el procedimiento, con el rango **cerrado-abierto**: `>= desde`,
     * `< hasta`. Si el mock usara un rango cerrado, «el día 5» dejaría afuera o de más las
     * citas de medianoche y la agenda del #52 se vería distinta según el modo.
     */
    async listar(filtros = {}) {
        let resultado = [...citas];

        if (filtros.desde) {
            resultado = resultado.filter((cita) => (cita.fechaHora ?? '') >= filtros.desde!);
        }

        if (filtros.hasta) {
            resultado = resultado.filter((cita) => (cita.fechaHora ?? '') < filtros.hasta!);
        }

        if (filtros.empleadoId) {
            resultado = resultado.filter((cita) => cita.empleadoAsignadoId === filtros.empleadoId);
        }

        if (filtros.estadoCitaId) {
            resultado = resultado.filter((cita) => cita.estadoCitaId === filtros.estadoCitaId);
        }

        if (filtros.clienteId) {
            resultado = resultado.filter((cita) => cita.clienteId === filtros.clienteId);
        }

        resultado.sort((a, b) => (a.fechaHora ?? '').localeCompare(b.fechaHora ?? ''));

        return demora(resultado);
    },

    async obtener(id) {
        return demora(citas.find((cita) => cita.id === id) ?? null);
    },

    async listarCatalogos() {
        return demora(CATALOGOS_DE_CITAS as CatalogosDeCitas);
    },

    /**
     * Las mismas reglas que `sp_Citas_Insertar`, y **el mock no es más permisivo**:
     *
     * - los cinco obligatorios del criterio 3;
     * - el cliente y el vehículo activos (la regla del #41);
     * - y **el vehículo tiene que ser del cliente elegido** —la regla de negocio 2 del criterio
     *   2, que ninguna llave foránea impone y que sin este chequeo el mock dejaría pasar—.
     */
    async crear(datos: CitaNueva) {
        if (!datos.clienteId || !datos.vehiculoId || !datos.servicioId || !datos.empleadoAsignadoId || !datos.fechaHora || !datos.duracionEstimadaMin) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        const cliente = leerClientes().find((item) => item.id === datos.clienteId);

        if (!cliente || !cliente.activo) {
            throw new ErrorDeNegocio('El cliente no existe o está inactivo.');
        }

        const vehiculo = leerVehiculos().find((item) => item.id === datos.vehiculoId);

        if (!vehiculo || !vehiculo.activo) {
            throw new ErrorDeNegocio('El vehículo no existe o está inactivo.');
        }

        if (vehiculo.clienteId !== datos.clienteId) {
            throw new ErrorDeNegocio('El vehículo seleccionado no pertenece al cliente elegido.');
        }

        const servicio = CATALOGOS_DE_CITAS.servicios.find((item) => item.id === datos.servicioId);
        const mecanico = CATALOGOS_DE_CITAS.mecanicos.find((item) => item.id === datos.empleadoAsignadoId);
        const estadoInicial = CATALOGOS_DE_CITAS.estados.find((item) => item.nombre === ESTADO_INICIAL);

        const nueva: Cita = {
            id: citas.reduce((max, cita) => Math.max(max, cita.id), 0) + 1,
            // Criterio 4: el consecutivo y el estado los pone el sistema, no el formulario.
            codigo: siguienteCodigo(datos.fechaHora),
            clienteId: datos.clienteId,
            clienteNombre: cliente.nombre,
            vehiculoId: datos.vehiculoId,
            placa: vehiculo.placa,
            marca: vehiculo.marca,
            modelo: vehiculo.modelo,
            servicioId: datos.servicioId,
            servicio: servicio?.nombre ?? null,
            empleadoAsignadoId: datos.empleadoAsignadoId,
            empleadoNombre: mecanico?.nombre ?? null,
            especialidad: mecanico?.especialidad ?? null,
            fechaHora: datos.fechaHora,
            duracionEstimadaMin: datos.duracionEstimadaMin,
            estadoCitaId: estadoInicial?.id ?? 1,
            estado: ESTADO_INICIAL,
            observaciones: datos.observaciones?.trim() || null
        };

        citas = [...citas, nueva];

        return demora(nueva);
    }
};

/** El 50602 del procedimiento, para que el #50 y el #52 lo compartan. */
export const citaInexistente = () => new ErrorDeNegocio(MENSAJE_CITA_INEXISTENTE);

/** Acceso al almacén para los tiquetes siguientes del módulo (#50, #52). */
export const almacenDeCitas = {
    leer: () => citas,
    escribir: (nuevas: Cita[]) => {
        citas = nuevas;
    }
};
