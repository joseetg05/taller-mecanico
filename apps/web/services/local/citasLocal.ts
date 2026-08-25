import { CatalogosDeCitas, Cita, CitaNueva, PaginaDeCitas } from '@/types';
import { CitasService, ErrorDeNegocio } from '../contratos';
import { demora, leerClientes, leerVehiculos } from './almacen';
import { CATALOGOS_DE_CITAS, CITAS_SEMILLA } from '../../data/citas-semilla';
import { ESTADO_INICIAL, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_MECANICO_OCUPADO, MENSAJE_CITA_INEXISTENTE, MENSAJE_FECHA_REQUERIDA, MENSAJE_MOTIVO_REQUERIDO, MENSAJE_NO_REPROGRAMABLE, esTerminal, transicionesDe } from '../../data/citas';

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

    /**
     * #292: el mismo filtrado de `listar`, más búsqueda, orden y paginación en memoria — el mock
     * no tiene base de datos que pagine de verdad, pero el *shape* `{ items, total }` es el mismo.
     */
    async listarPaginado(filtros = {}): Promise<PaginaDeCitas> {
        const base = await citasLocal.listar(filtros);
        let resultado = base;

        if (filtros.busqueda?.trim()) {
            const texto = filtros.busqueda.trim().toLowerCase();
            resultado = resultado.filter((cita) =>
                [cita.codigo, cita.clienteNombre, cita.placa, cita.servicio, cita.empleadoNombre, cita.estado]
                    .filter((campo): campo is string => Boolean(campo))
                    .some((campo) => campo.toLowerCase().includes(texto))
            );
        }

        const pagina = filtros.pagina ?? 1;
        const tamanioPagina = filtros.tamanioPagina ?? 25;
        const inicio = (pagina - 1) * tamanioPagina;

        return demora({
            items: resultado.slice(inicio, inicio + tamanioPagina),
            total: resultado.length,
            pagina,
            tamanioPagina
        });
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

        /*
         * Criterio 1 del #51: «cuando se **guarda** o reprograma». El #49 dejó el alta sin esta
         * validación porque era del #51; acá se agrega, igual que en el procedimiento.
         */
        exigirDisponibilidad(datos.empleadoAsignadoId, datos.fechaHora, datos.duracionEstimadaMin);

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
            puesto: mecanico?.puesto ?? null,
            fechaHora: datos.fechaHora,
            duracionEstimadaMin: datos.duracionEstimadaMin,
            estadoCitaId: estadoInicial?.id ?? 1,
            estado: ESTADO_INICIAL,
            observaciones: datos.observaciones?.trim() || null
        };

        citas = [...citas, nueva];

        return demora(nueva);
    },

    /**
     * Edición (#50). Lo que no viaja no se toca, y **se revalida el par cliente/vehículo
     * completo**: si sólo viaja uno, se compara contra el que queda en la cita. Sin eso,
     * cambiar de cliente sin cambiar de vehículo dejaría la cita con el auto de otra persona.
     *
     * Y la disponibilidad, cuando se mueve la fecha, la duración o el mecánico — igual que hace
     * `sp_Citas_Actualizar`.
     */
    async actualizar(id, cambios) {
        const actual = citas.find((cita) => cita.id === id);

        if (!actual) {
            throw citaInexistente();
        }

        const clienteId = cambios.clienteId ?? actual.clienteId;
        const vehiculoId = cambios.vehiculoId ?? actual.vehiculoId;
        const empleadoAsignadoId = cambios.empleadoAsignadoId ?? actual.empleadoAsignadoId;
        const fechaHora = cambios.fechaHora ?? actual.fechaHora;
        const duracion = cambios.duracionEstimadaMin ?? actual.duracionEstimadaMin;

        const vehiculo = leerVehiculos().find((item) => item.id === vehiculoId);

        if (!vehiculo || !vehiculo.activo) {
            throw new ErrorDeNegocio('El vehículo no existe o está inactivo.');
        }

        if (vehiculo.clienteId !== clienteId) {
            throw new ErrorDeNegocio('El vehículo seleccionado no pertenece al cliente elegido.');
        }

        if (cambios.fechaHora || cambios.empleadoAsignadoId || cambios.duracionEstimadaMin) {
            exigirDisponibilidad(empleadoAsignadoId, fechaHora, duracion, id);
        }

        const cliente = leerClientes().find((item) => item.id === clienteId);
        const servicio = CATALOGOS_DE_CITAS.servicios.find((item) => item.id === (cambios.servicioId ?? actual.servicioId));
        const mecanico = CATALOGOS_DE_CITAS.mecanicos.find((item) => item.id === empleadoAsignadoId);

        const fusionada: Cita = {
            ...actual,
            clienteId,
            clienteNombre: cliente?.nombre ?? actual.clienteNombre,
            vehiculoId,
            placa: vehiculo.placa,
            marca: vehiculo.marca,
            modelo: vehiculo.modelo,
            servicioId: cambios.servicioId ?? actual.servicioId,
            servicio: servicio?.nombre ?? actual.servicio,
            empleadoAsignadoId,
            empleadoNombre: mecanico?.nombre ?? actual.empleadoNombre,
            puesto: mecanico?.puesto ?? actual.puesto,
            fechaHora,
            duracionEstimadaMin: duracion,
            observaciones: cambios.observaciones === undefined ? actual.observaciones : cambios.observaciones.trim() || null
        };

        citas = citas.map((cita) => (cita.id === id ? fusionada : cita));

        return demora(fusionada);
    },

    /**
     * Cambio de estado (#50). Replica **la misma máquina de estados** que
     * `sp_Citas_ValidarTransicion`, incluidas las reglas que el issue no nombra: los dos
     * terminales, el motivo obligatorio al cancelar, la fecha obligatoria al reprogramar y la
     * disponibilidad del mecánico.
     *
     * Y el motivo se **anexa** a `Observaciones` con el mismo formato, porque `Citas` no tiene
     * columna de motivo (§2.b del #50). Lo que el mock no puede replicar es el registro en
     * `Bitacoras`: no hay usuario ni IP de los que hablar en `localStorage`.
     */
    async cambiarEstado(id, datos) {
        const actual = citas.find((cita) => cita.id === id);

        if (!actual) {
            throw citaInexistente();
        }

        const nuevo = CATALOGOS_DE_CITAS.estados.find((estado) => estado.id === datos.estadoCitaId);

        if (!nuevo) {
            throw new ErrorDeNegocio('El estado de cita seleccionado no existe.');
        }

        const destino = nuevo.nombre.toLowerCase();

        // El literal del criterio 4 va primero: es el que el criterio pide palabra por palabra.
        if (destino === 'reprogramada' && esTerminal(actual.estado)) {
            throw new ErrorDeNegocio(MENSAJE_NO_REPROGRAMABLE);
        }

        if (esTerminal(actual.estado)) {
            throw new ErrorDeNegocio('Una cita atendida o cancelada no admite más cambios de estado.');
        }

        if (actual.estado !== nuevo.nombre && !transicionesDe(actual.estado).includes(nuevo.nombre)) {
            throw new ErrorDeNegocio(`No se puede pasar una cita de '${actual.estado}' a '${nuevo.nombre}'.`);
        }

        const motivo = datos.motivo?.trim() || null;

        if (destino === 'cancelada' && !motivo) {
            throw new ErrorDeNegocio(MENSAJE_MOTIVO_REQUERIDO);
        }

        let fechaHora = actual.fechaHora;

        if (destino === 'reprogramada') {
            if (!datos.fechaHora) {
                throw new ErrorDeNegocio(MENSAJE_FECHA_REQUERIDA);
            }

            exigirDisponibilidad(actual.empleadoAsignadoId, datos.fechaHora, actual.duracionEstimadaMin, id);
            fechaHora = datos.fechaHora;
        }

        const nota = motivo ? `${nuevo.nombre}: ${motivo}` : null;
        const observaciones = nota ? (actual.observaciones ? `${actual.observaciones} | ${nota}` : nota).slice(0, 300) : actual.observaciones;

        const cambiada: Cita = { ...actual, estadoCitaId: nuevo.id, estado: nuevo.nombre, fechaHora, observaciones };

        citas = citas.map((cita) => (cita.id === id ? cambiada : cita));

        return demora(cambiada);
    },

    async consultarDisponibilidad(empleadoId, fechaHora, duracionEstimadaMin, citaId) {
        return demora(consultarDisponibilidadLocal(empleadoId, fechaHora, duracionEstimadaMin, citaId));
    }
};

/**
 * Consulta de disponibilidad (#51). Devuelve **los conflictos**, no un sí/no, porque el criterio
 * 2 pide indicar con cuál choca.
 */
export const consultarDisponibilidadLocal = (empleadoId: number, fechaHora: string, duracionEstimadaMin?: number, citaId?: number) => {
    const inicio = new Date(fechaHora).getTime();
    const fin = inicio + (duracionEstimadaMin ?? 60) * 60000;

    const conflictos = citas
        .filter((cita) => {
            if (cita.id === citaId || cita.empleadoAsignadoId !== empleadoId || !cita.fechaHora) {
                return false;
            }

            // Criterio 3: las terminales no ocupan.
            if (esTerminal(cita.estado)) {
                return false;
            }

            const otroInicio = new Date(cita.fechaHora).getTime();
            const otroFin = otroInicio + (cita.duracionEstimadaMin ?? 60) * 60000;

            // Intervalos abiertos: dos citas pegadas no se pisan.
            return otroInicio < fin && otroFin > inicio;
        })
        .map((cita) => ({
            id: cita.id,
            codigo: cita.codigo,
            fechaHora: cita.fechaHora,
            duracionEstimadaMin: cita.duracionEstimadaMin ?? 60,
            estado: cita.estado ?? '',
            clienteNombre: cita.clienteNombre,
            placa: cita.placa
        }));

    return { disponible: conflictos.length === 0, conflictos };
};

/**
 * El solapamiento, con la misma regla que `sp_Citas_ValidarDisponibilidad`: intervalos
 * abiertos —dos citas pegadas no se pisan— y **las terminales no ocupan agenda**.
 *
 * Nace acá por el criterio 2 del #50, pero **el dueño es el #51**: es el que le va a agregar el
 * horario del taller y los días no laborables.
 */
function exigirDisponibilidad(empleadoId: number, fechaHora: string | null, duracion: number | null, idAExcluir?: number): void {
    if (!fechaHora) {
        return;
    }

    const inicio = new Date(fechaHora).getTime();
    const fin = inicio + (duracion ?? 60) * 60000;

    const choque = citas.find((cita) => {
        if (cita.id === idAExcluir || cita.empleadoAsignadoId !== empleadoId || !cita.fechaHora || esTerminal(cita.estado)) {
            return false;
        }

        const otroInicio = new Date(cita.fechaHora).getTime();
        const otroFin = otroInicio + (cita.duracionEstimadaMin ?? 60) * 60000;

        return otroInicio < fin && otroFin > inicio;
    });

    if (choque) {
        const desde = new Date(choque.fechaHora!).toLocaleString('es-CR');

        /* El literal del criterio 2 del #51 primero y completo; el detalle después. */
        throw new ErrorDeNegocio(`${MENSAJE_MECANICO_OCUPADO} Choca con ${choque.codigo} (${choque.clienteNombre}, ${choque.placa}) del ${desde}.`);
    }
}

/** El 50602 del procedimiento, para que el #50 y el #52 lo compartan. */
export const citaInexistente = () => new ErrorDeNegocio(MENSAJE_CITA_INEXISTENTE);

/** Acceso al almacén para los tiquetes siguientes del módulo (#50, #52). */
export const almacenDeCitas = {
    leer: () => citas,
    escribir: (nuevas: Cita[]) => {
        citas = nuevas;
    }
};
