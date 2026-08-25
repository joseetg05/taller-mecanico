import { FotoDeRecepcion, PaginaDeRecepciones, Recepcion, RecepcionNueva } from '@/types';
import { ErrorDeNegocio, RecepcionesService } from '../contratos';
import { demora, escribirVehiculos, leerClientes, leerVehiculos } from './almacen';
import { CONFIRMAR_KILOMETRAJE_MENOR, MENSAJE_ARCHIVO_INVALIDO, MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_RECEPCION_INEXISTENTE, TAMANIO_MAXIMO, TIPOS_DE_IMAGEN } from '../../data/recepciones';

/**
 * Recepciones en memoria del módulo. Arranca **vacío**: una recepción es un hecho que ocurre en el
 * taller, y sembrar recepciones inventadas haría que el kilometraje de la semilla de vehículos
 * mintiera.
 *
 * **El mock genera el consecutivo con la misma regla que el procedimiento** —`REC-<año>-<4
 * dígitos>`, contador por año— para que el criterio 2 se vea igual en los dos modos.
 */
let recepciones: Recepcion[] = [];

function siguienteCodigo(fechaHora: string): string {
    const anio = new Date(fechaHora).getFullYear();
    const prefijo = `REC-${anio}-`;

    const ultimo = recepciones
        .filter((item) => item.codigo.startsWith(prefijo))
        .map((item) => Number(item.codigo.slice(prefijo.length)))
        .reduce((max, numero) => (Number.isFinite(numero) ? Math.max(max, numero) : max), 0);

    return `${prefijo}${String(ultimo + 1).padStart(4, '0')}`;
}

/**
 * El último kilometraje conocido: el mayor entre la ficha del vehículo y las recepciones. La misma
 * regla que `sp_Recepciones_UltimoKilometraje`.
 */
function ultimoKilometrajeDe(vehiculoId: number): number | null {
    const deLaFicha = leerVehiculos().find((item) => item.id === vehiculoId)?.kilometrajeActual ?? null;
    const deLasRecepciones = recepciones.filter((item) => item.vehiculoId === vehiculoId).map((item) => item.kilometrajeActual ?? 0);

    const todos = [deLaFicha, ...deLasRecepciones].filter((valor): valor is number => valor !== null);

    return todos.length > 0 ? Math.max(...todos) : null;
}

export const recepcionesLocal: RecepcionesService = {
    async listar(filtros = {}) {
        let resultado = [...recepciones];

        if (filtros.clienteId) {
            resultado = resultado.filter((item) => item.clienteId === filtros.clienteId);
        }

        if (filtros.vehiculoId) {
            resultado = resultado.filter((item) => item.vehiculoId === filtros.vehiculoId);
        }

        if (filtros.desde) {
            resultado = resultado.filter((item) => (item.fechaHoraIngreso ?? '') >= filtros.desde!);
        }

        if (filtros.hasta) {
            resultado = resultado.filter((item) => (item.fechaHoraIngreso ?? '') < filtros.hasta!);
        }

        // Más reciente primero, igual que el procedimiento.
        resultado.sort((a, b) => (b.fechaHoraIngreso ?? '').localeCompare(a.fechaHoraIngreso ?? ''));

        return demora(resultado);
    },

    /** #292: mismo filtrado de `listar`, más búsqueda, orden y paginación en memoria. */
    async listarPaginado(filtros = {}): Promise<PaginaDeRecepciones> {
        const base = await recepcionesLocal.listar(filtros);
        let resultado = base;

        if (filtros.busqueda?.trim()) {
            const texto = filtros.busqueda.trim().toLowerCase();
            resultado = resultado.filter((item) =>
                [item.codigo, item.clienteNombre, item.placa, item.motivoVisita, item.empleadoRecibeNombre]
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
        return demora(recepciones.find((item) => item.id === id) ?? null);
    },

    async ultimoKilometraje(vehiculoId) {
        return demora({ vehiculoId, ultimoKilometraje: ultimoKilometrajeDe(vehiculoId) });
    },

    /**
     * Las mismas reglas que `sp_Recepciones_Insertar`, y **el mock no es más permisivo**: los
     * cuatro obligatorios, el cliente y el vehículo activos, el vehículo del cliente, y el
     * criterio 4 con su marca de confirmación.
     *
     * Y **actualiza el kilometraje del vehículo** (criterio 5): sin eso, el mock dejaría la ficha
     * desincronizada y el criterio no se vería.
     */
    async crear(datos: RecepcionNueva) {
        if (!datos.clienteId || !datos.vehiculoId || !datos.empleadoRecibeId || datos.kilometrajeActual === undefined || datos.kilometrajeActual === null) {
            throw new ErrorDeNegocio(MENSAJE_CAMPOS_OBLIGATORIOS);
        }

        if (datos.kilometrajeActual < 0) {
            throw new ErrorDeNegocio('El kilometraje no puede ser negativo.');
        }

        const cliente = leerClientes().find((item) => item.id === datos.clienteId);

        if (!cliente || !cliente.activo) {
            throw new ErrorDeNegocio('El cliente no existe o está inactivo.');
        }

        const vehiculos = leerVehiculos();
        const vehiculo = vehiculos.find((item) => item.id === datos.vehiculoId);

        if (!vehiculo || !vehiculo.activo) {
            throw new ErrorDeNegocio('El vehículo no existe o está inactivo.');
        }

        if (vehiculo.clienteId !== datos.clienteId) {
            throw new ErrorDeNegocio('El vehículo seleccionado no pertenece al cliente elegido.');
        }

        /*
         * Criterio 4: **advertencia, no rechazo**. Sólo corta si es menor Y no viene confirmado,
         * igual que el procedimiento.
         */
        const ultimo = ultimoKilometrajeDe(datos.vehiculoId);

        if (ultimo !== null && datos.kilometrajeActual < ultimo && !datos.kilometrajeConfirmado) {
            throw new ErrorDeNegocio(`El kilometraje es menor al último registrado (${ultimo} km). ¿Desea continuar?`);
        }

        const fechaHoraIngreso = datos.fechaHoraIngreso ?? new Date().toISOString();
        const siguienteId = recepciones.reduce((max, item) => Math.max(max, item.id), 0) + 1;

        // Los renglones vacíos se descartan, igual que el `OPENJSON` del procedimiento.
        const conTexto = <T extends { descripcion: string }>(lista: T[] | undefined) => (lista ?? []).filter((item) => item.descripcion.trim() !== '');

        const nueva: Recepcion = {
            id: siguienteId,
            codigo: siguienteCodigo(fechaHoraIngreso),
            clienteId: datos.clienteId,
            clienteNombre: cliente.nombre,
            vehiculoId: datos.vehiculoId,
            placa: vehiculo.placa,
            marca: vehiculo.marca,
            modelo: vehiculo.modelo,
            fechaHoraIngreso,
            kilometrajeActual: datos.kilometrajeActual,
            nivelCombustible: datos.nivelCombustible?.trim() || null,
            motivoVisita: datos.motivoVisita?.trim() || null,
            descripcionProblema: datos.descripcionProblema?.trim() || null,
            empleadoRecibeId: datos.empleadoRecibeId,
            empleadoRecibeNombre: null,
            fechaEstimadaEntrega: datos.fechaEstimadaEntrega ?? null,
            observaciones: datos.observaciones?.trim() || null,
            accesorios: conTexto(datos.accesorios).map((item, indice) => ({ id: indice + 1, descripcion: item.descripcion.trim() })),
            danios: conTexto(datos.danios).map((item, indice) => ({ id: indice + 1, descripcion: item.descripcion.trim(), zona: item.zona?.trim() || null }))
        };

        recepciones = [...recepciones, nueva];

        /*
         * Criterio 5: el kilometraje del vehículo, **siempre con lo recibido** —incluso si es
         * menor—. Es el dato de este ingreso; la serie histórica la conservan las recepciones.
         */
        escribirVehiculos(vehiculos.map((item) => (item.id === datos.vehiculoId ? { ...item, kilometrajeActual: datos.kilometrajeActual } : item)));

        return demora(nueva);
    },

    /**
     * #54. En el mock **no hay disco ni servidor**, así que la foto se guarda como un `data:` URL
     * en memoria: es lo que el `<img>` necesita y lo único que `localStorage` puede sostener.
     *
     * Las validaciones del criterio 2 **sí se replican** —tamaño y tipo—, o el mock sería más
     * permisivo que la API y un flujo que anda sin `NEXT_PUBLIC_API_URL` fallaría contra HTTP.
     *
     * Lo que el mock **no** puede replicar es la verificación por los **primeros bytes**: el
     * navegador da el `type` que el sistema operativo declaró, no el contenido real. Contra la API
     * un `.jpg` que es un script se rechaza; acá pasaría. Está anotado en `docs/DUDAS-41-65.md`.
     */
    async subirFoto(recepcionId, archivo) {
        const recepcion = recepciones.find((item) => item.id === recepcionId);

        if (!recepcion) {
            throw recepcionInexistente();
        }

        if (archivo.size > TAMANIO_MAXIMO || !TIPOS_DE_IMAGEN.includes(archivo.type)) {
            throw new ErrorDeNegocio(MENSAJE_ARCHIVO_INVALIDO);
        }

        const ruta = await new Promise<string>((resolver, rechazar) => {
            const lector = new FileReader();
            lector.onload = () => resolver(String(lector.result));
            lector.onerror = () => rechazar(new ErrorDeNegocio(MENSAJE_ARCHIVO_INVALIDO));
            lector.readAsDataURL(archivo);
        });

        const siguienteIdDeFoto = recepciones.reduce((max, item) => Math.max(max, ...(item.fotos ?? []).map((foto) => foto.id), 0), 0) + 1;

        const foto: FotoDeRecepcion = { id: siguienteIdDeFoto, ruta, fechaCarga: new Date().toISOString() };

        recepciones = recepciones.map((item) => (item.id === recepcionId ? { ...item, fotos: [...(item.fotos ?? []), foto] } : item));

        return demora(foto);
    },

    async eliminarFoto(fotoId) {
        const dueña = recepciones.find((item) => (item.fotos ?? []).some((foto) => foto.id === fotoId));

        if (!dueña) {
            throw new ErrorDeNegocio('La fotografía no existe.');
        }

        recepciones = recepciones.map((item) =>
            item.id === dueña.id ? { ...item, fotos: (item.fotos ?? []).filter((foto) => foto.id !== fotoId) } : item
        );

        await demora(undefined);
    }
};

/** El 50702 del procedimiento, para que el #54 lo comparta. */
export const recepcionInexistente = () => new ErrorDeNegocio(MENSAJE_RECEPCION_INEXISTENTE);

/** Acceso al almacén para el #54 (fotografías y consulta). */
export const almacenDeRecepciones = {
    leer: () => recepciones,
    escribir: (nuevas: Recepcion[]) => {
        recepciones = nuevas;
    }
};

/** Reexportado para que el diálogo use el mismo literal que la API. */
export { CONFIRMAR_KILOMETRAJE_MENOR };
