'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTablePageEvent, DataTableSortEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { SelectButton } from 'primereact/selectbutton';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CambioDeEstadoDeCita, CatalogosDeCitas, Cita, CitaNueva, Cliente, DisponibilidadDelMecanico, OpcionDeCita, Vehiculo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_SIN_ESPACIOS,
    ClaveDeRango,
    MENSAJE_AGENDA_FALLIDA,
    MENSAJE_SIN_CITAS_EN_RANGO,
    RANGOS_DE_AGENDA,
    esCitaInactiva,
    horaDeFin,
    inicioDelDia,
    CONFIRMAR_CANCELACION,
    DURACION_MAXIMA,
    DURACION_POR_OMISION,
    ESTADO_INICIAL,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_CATALOGOS_FALLIDOS,
    MENSAJE_ESTADO_ACTUALIZADO,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_MECANICO_OCUPADO,
    MENSAJE_FECHA_REQUERIDA,
    MENSAJE_HORARIO_LIBRE,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_CITAS,
    MENSAJE_SIN_COINCIDENCIAS,
    SIN_VEHICULOS_DEL_CLIENTE,
    esTerminal,
    severidadDeEstado,
    transicionesDe
} from '../../../data/citas';
import { ErrorDeNegocio, ErrorHttp, citasService, clientesService, vehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import AgendaDeCitas from './AgendaDeCitas';

type Errores = Partial<Record<'clienteId' | 'vehiculoId' | 'servicioId' | 'empleadoAsignadoId' | 'fechaHora' | 'duracionEstimadaMin', string>>;

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const CATALOGOS_VACIOS: CatalogosDeCitas = { servicios: [], mecanicos: [], estados: [] };

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/** El SP entiende `campo` y `campo_desc`; la grilla manda 1 o -1. */
const CAMPOS_ORDENABLES_LISTA: Record<string, string> = { fechaHora: 'fecha', clienteNombre: 'cliente', estado: 'estado' };

const ordenParaLaApi = (campo: string | undefined, direccion: number | undefined | null): string | undefined => {
    const base = campo ? CAMPOS_ORDENABLES_LISTA[campo] : undefined;

    if (!base) {
        return undefined;
    }

    return direccion === -1 ? `${base}_desc` : base;
};

const CitasPage = () => {
    const [citas, setCitas] = useState<Cita[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /* --- #52: los filtros de la agenda, que van al servidor --- */

    /**
     * Criterio 2. Los tres filtros van a `sp_Citas_Listar` y **no** al array ya cargado.
     *
     * En usuarios, roles, clientes y vehículos el filtrado quedó en el cliente porque las listas
     * son chicas. **Las citas son distintas**: crecen sin techo con el tiempo, y el criterio pide
     * filtrar por rango de fechas — que es exactamente el filtro que evita traerlas todas.
     */
    const [rango, setRango] = useState<ClaveDeRango>('semana');
    const [empleadoFiltrado, setEmpleadoFiltrado] = useState<number | null>(null);
    const [estadoFiltrado, setEstadoFiltrado] = useState<number | null>(null);
    /** Criterio 1: las dos vistas. 0 = calendario, 1 = lista. */
    const [vista, setVista] = useState(0);
    /** Criterio 4: la cita cuyo detalle está abierto. */
    const [detalleDe, setDetalleDe] = useState<Cita | null>(null);

    const [catalogos, setCatalogos] = useState<CatalogosDeCitas>(CATALOGOS_VACIOS);
    const [clientes, setClientes] = useState<Cliente[]>([]);

    /*
     * #292 (RF-078/TRV-03): la pestaña de Lista pagina de verdad contra `sp_Citas_Listar`, con su
     * propio fetch — **el Calendario sigue usando `citas`** (el rango completo, sin paginar): un
     * mes de agenda no se resuelve trayendo una página de diez citas a la vez, y ninguno de los
     * dos criterios de la #52 (las dos vistas comparten un solo array) se puede cumplir a la vez
     * que la lista pagina de verdad. Se documenta como decisión en `docs/DUDAS-289-292.md`.
     */
    const [citasLista, setCitasLista] = useState<Cita[]>([]);
    const [totalLista, setTotalLista] = useState(0);
    const [cargandoLista, setCargandoLista] = useState(true);
    const [primeraFilaLista, setPrimeraFilaLista] = useState(0);
    const [tamanioPaginaLista, setTamanioPaginaLista] = useState(10);
    const [campoOrdenLista, setCampoOrdenLista] = useState<string | undefined>('fechaHora');
    const [direccionOrdenLista, setDireccionOrdenLista] = useState<1 | -1>(1);
    const [busquedaLista, setBusquedaLista] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [clienteId, setClienteId] = useState<number | null>(null);
    /**
     * Criterio 2: los vehículos del cliente elegido, **pedidos al servidor** con
     * `GET /vehiculos?clienteId=` — el filtro que el #46 dejó servido. Traer todos y filtrar en
     * memoria funcionaría hoy y dejaría de funcionar con mil vehículos.
     */
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
    const [cargandoVehiculos, setCargandoVehiculos] = useState(false);
    const [vehiculoId, setVehiculoId] = useState<number | null>(null);
    const [servicioId, setServicioId] = useState<number | null>(null);
    const [empleadoAsignadoId, setEmpleadoAsignadoId] = useState<number | null>(null);
    const [fechaHora, setFechaHora] = useState<Date | null>(null);
    const [duracionEstimadaMin, setDuracionEstimadaMin] = useState<number | null>(DURACION_POR_OMISION);
    const [observaciones, setObservaciones] = useState('');
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    /**
     * #51. El resultado de consultar la disponibilidad del mecánico, para **avisar antes de
     * guardar**.
     *
     * Es comodidad, no la regla: la API rechaza el alta con 409 aunque esto no se haya
     * consultado (criterio 4). Por eso el botón de guardar **no** se deshabilita cuando hay
     * conflicto — el usuario puede intentarlo y recibir el rechazo real, y así la pantalla no
     * puede quedar más restrictiva que el servidor por un aviso desactualizado.
     */
    const [disponibilidad, setDisponibilidad] = useState<DisponibilidadDelMecanico | null>(null);
    const [consultandoDisponibilidad, setConsultandoDisponibilidad] = useState(false);

    /* --- #50: el cambio de estado --- */

    /**
     * La cita cuyo estado se está cambiando, y a qué estado. Un diálogo propio y no un
     * `confirmDialog` porque **dos de los seis estados piden un dato**: la fecha nueva al
     * reprogramar (criterio 2) y el motivo al cancelar (criterio 3). Un diálogo de confirmación
     * no tiene dónde escribirlos.
     */
    const [cambioDeEstado, setCambioDeEstado] = useState<{ cita: Cita; estado: { id: number; nombre: string } } | null>(null);
    const [motivo, setMotivo] = useState('');
    const [nuevaFecha, setNuevaFecha] = useState<Date | null>(null);
    const [errorMotivo, setErrorMotivo] = useState<string | null>(null);
    const [errorNuevaFecha, setErrorNuevaFecha] = useState<string | null>(null);
    const [cambiandoEstado, setCambiandoEstado] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('citas');
    const soloLectura = !permisos.tiene('citas/registrar');
    /**
     * `citas/cancelar` y no `citas/modificar`: es la clave que el catálogo ya tenía separada, y
     * es la que el endpoint de estado exige. Un rol que puede corregir la hora de una cita no
     * necesariamente puede cancelarla.
     */
    const puedeCambiarEstado = permisos.tiene('citas/cancelar');

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    /**
     * El rango elegido, como el par cerrado-abierto que el procedimiento espera.
     *
     * `'todo'` devuelve `{}`: sin filtro de fechas. Los demás arrancan **hoy a medianoche** —no
     * «ahora»— porque una agenda de hoy tiene que incluir la cita de las 8 aunque ya sean las 10.
     */
    const rangoDeFechas = useMemo((): { desde?: string; hasta?: string } => {
        const dias = RANGOS_DE_AGENDA.find((item) => item.clave === rango)?.dias ?? 0;

        if (dias === 0) {
            return {};
        }

        const desde = inicioDelDia(new Date());
        const hasta = new Date(desde);
        hasta.setDate(hasta.getDate() + dias);

        return { desde: desde.toISOString(), hasta: hasta.toISOString() };
    }, [rango]);

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setCitas(
                await citasService.listar({
                    ...rangoDeFechas,
                    empleadoId: empleadoFiltrado ?? undefined,
                    estadoCitaId: estadoFiltrado ?? undefined
                })
            );
        } catch (error) {
            setCitas([]);
            // Criterio 5 del #52: el literal de la agenda, distinto del de la lista simple.
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_AGENDA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    /**
     * Criterio 2: al cambiar cualquier filtro se recarga, y **las dos vistas se actualizan**
     * porque las dos leen del mismo `citas`. No hay dos estados que sincronizar.
     */
    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rango, empleadoFiltrado, estadoFiltrado]);

    /**
     * #292: la pestaña de Lista, aparte. Mismos filtros de arriba (rango, mecánico, estado) más
     * búsqueda, orden y paginación — resueltos por `sp_Citas_Listar` en la base.
     */
    const cargarLista = async () => {
        setCargandoLista(true);

        try {
            const pagina = await citasService.listarPaginado({
                ...rangoDeFechas,
                empleadoId: empleadoFiltrado ?? undefined,
                estadoCitaId: estadoFiltrado ?? undefined,
                busqueda: busquedaLista || undefined,
                pagina: Math.floor(primeraFilaLista / tamanioPaginaLista) + 1,
                tamanioPagina: tamanioPaginaLista,
                orden: ordenParaLaApi(campoOrdenLista, direccionOrdenLista) as never
            });
            setCitasLista(pagina.items);
            setTotalLista(pagina.total);
        } catch {
            setCitasLista([]);
            setTotalLista(0);
        } finally {
            setCargandoLista(false);
        }
    };

    useEffect(() => {
        cargarLista();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rango, empleadoFiltrado, estadoFiltrado, primeraFilaLista, tamanioPaginaLista, campoOrdenLista, direccionOrdenLista, busquedaLista]);

    // La búsqueda de la pestaña de Lista espera a que la persona deje de escribir.
    useEffect(() => {
        const temporizador = setTimeout(() => {
            setBusquedaLista(filtro.trim());
            setPrimeraFilaLista(0);
        }, 350);

        return () => clearTimeout(temporizador);
    }, [filtro]);

    /**
     * Los catálogos y los clientes, **en peticiones separadas**: piden permisos distintos
     * (`citas/consultar` y `clientes/consultar`), así que un 403 en uno no puede tumbar el otro.
     * Es la lección del #34.
     */
    useEffect(() => {
        if (permisos.cargando) {
            return;
        }

        /*
         * Los catálogos se piden **siempre**, también en modo lectura: desde el #52 alimentan los
         * filtros de mecánico y estado del criterio 2, que un usuario de sólo lectura tiene todo
         * el derecho de usar. Es el mismo ajuste que el #46 hizo con los clientes en vehículos.
         */
        citasService
            .listarCatalogos()
            .then(setCatalogos)
            .catch((error) => mostrarError(error, MENSAJE_CATALOGOS_FALLIDOS));

        // Los clientes son sólo para el diálogo de alta.
        if (!soloLectura) {
            clientesService
                .listar()
                .then(setClientes)
                .catch(() => setClientes([]));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permisos.cargando, soloLectura]);

    /**
     * Criterio 2. Cambiar de cliente **limpia el vehículo elegido**: si no, queda seleccionado
     * uno del cliente anterior, el desplegable ya no lo muestra pero el estado lo sigue
     * teniendo, y guardar mandaría un par cliente/vehículo que el procedimiento rechaza con un
     * mensaje que el usuario no puede explicar. Es la misma trampa que marca/modelo en el #44.
     */
    useEffect(() => {
        setVehiculoId(null);
        setVehiculos([]);

        if (!clienteId) {
            return;
        }

        setCargandoVehiculos(true);

        vehiculosService
            .listar(clienteId)
            .then((leidos) => setVehiculos(leidos.filter((vehiculo) => vehiculo.activo)))
            .catch(() => setVehiculos([]))
            .finally(() => setCargandoVehiculos(false));
    }, [clienteId]);

    /**
     * #51: consulta la disponibilidad cuando ya hay mecánico, fecha y duración.
     *
     * Se dispara al cambiar cualquiera de los tres, y **no bloquea el guardado**: sólo informa.
     * Si la consulta falla, no se dice nada —el aviso es un extra— y el alta recibirá el 409 del
     * servidor si corresponde.
     */
    useEffect(() => {
        if (!empleadoAsignadoId || !fechaHora || !duracionEstimadaMin) {
            setDisponibilidad(null);
            return;
        }

        let vigente = true;
        setConsultandoDisponibilidad(true);

        citasService
            .consultarDisponibilidad(empleadoAsignadoId, fechaHora.toISOString(), duracionEstimadaMin)
            .then((leida) => vigente && setDisponibilidad(leida))
            .catch(() => vigente && setDisponibilidad(null))
            .finally(() => vigente && setConsultandoDisponibilidad(false));

        // La bandera evita que una consulta lenta sobrescriba el resultado de una posterior.
        return () => {
            vigente = false;
        };
    }, [empleadoAsignadoId, fechaHora, duracionEstimadaMin]);

    /** Sólo clientes activos: la regla del #41. */
    const clientesDisponibles = useMemo(() => clientes.filter((cliente) => cliente.activo), [clientes]);

    const abrirNuevo = () => {
        setClienteId(null);
        setVehiculoId(null);
        setServicioId(null);
        setEmpleadoAsignadoId(null);
        setFechaHora(null);
        setDuracionEstimadaMin(DURACION_POR_OMISION);
        setObservaciones('');
        setErrores({});
        setDisponibilidad(null);
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setErrores({});
    };

    /** Criterio 3: el literal único, en cada campo que falta. */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!clienteId) {
            nuevos.clienteId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!vehiculoId) {
            nuevos.vehiculoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!servicioId) {
            nuevos.servicioId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!fechaHora) {
            nuevos.fechaHora = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /*
         * El criterio 3 no nombra al mecánico ni a la duración, pero `EmpleadoAsignadoID` es
         * NOT NULL y la duración la exige la API (§2.d): sin ellos el alta falla igual, y
         * avisarlo acá es mejor que un 400 sobre un campo que el formulario dejó pasar.
         */
        if (!empleadoAsignadoId) {
            nuevos.empleadoAsignadoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!duracionEstimadaMin) {
            nuevos.duracionEstimadaMin = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    /** Criterio 5: si falla, el diálogo **sigue abierto con los datos**. */
    const guardar = async () => {
        if (!validar() || !clienteId || !vehiculoId || !servicioId || !empleadoAsignadoId || !fechaHora || !duracionEstimadaMin) {
            return;
        }

        setGuardando(true);

        try {
            /*
             * Ni `codigo` ni `estadoCitaId` viajan: el criterio 4 los fija y los pone el
             * procedimiento. Mandarlos responde 400 —el DTO no los declara— y está bien que
             * así sea: son del sistema, no del formulario.
             */
            const datos: CitaNueva = {
                clienteId,
                vehiculoId,
                servicioId,
                empleadoAsignadoId,
                fechaHora: fechaHora.toISOString(),
                duracionEstimadaMin,
                observaciones: observaciones.trim() || null
            };

            const creada = await citasService.crear(datos);
            setCitas((previas) => [...previas, creada].sort((a, b) => (a.fechaHora ?? '').localeCompare(b.fechaHora ?? '')));
            // La pestaña de Lista pagina aparte: se recarga desde el servidor.
            void cargarLista();

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creada.codigo, life: 3000 });
            cerrarDialogo();
        } catch (error) {
            mostrarError(error, MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- #50: estados de la cita --- */

    /**
     * Aplica el cambio. `pideMotivo` y `pideFecha` deciden qué se manda; **la validación real
     * está en el procedimiento** —esto sólo evita un viaje que iba a fallar—.
     *
     * El criterio 5 se cumple con lo que devuelve la API: la cita actualizada reemplaza a la
     * vieja en el estado local, así que la grilla se refresca **sin recargar la página**. Por
     * eso el endpoint devuelve la fila y no un 204.
     */
    const aplicarCambioDeEstado = async () => {
        if (!cambioDeEstado) {
            return;
        }

        const { cita, estado } = cambioDeEstado;
        const destino = estado.nombre.toLowerCase();
        const pideMotivo = destino === 'cancelada';
        const pideFecha = destino === 'reprogramada';

        const faltaMotivo = pideMotivo && motivo.trim().length < 3;
        const faltaFecha = pideFecha && !nuevaFecha;

        setErrorMotivo(faltaMotivo ? MENSAJE_MOTIVO_REQUERIDO : null);
        setErrorNuevaFecha(faltaFecha ? MENSAJE_FECHA_REQUERIDA : null);

        if (faltaMotivo || faltaFecha) {
            return;
        }

        setCambiandoEstado(true);

        try {
            const datos: CambioDeEstadoDeCita = {
                estadoCitaId: estado.id,
                ...(pideFecha && nuevaFecha ? { fechaHora: nuevaFecha.toISOString() } : {}),
                ...(pideMotivo ? { motivo: motivo.trim() } : {})
            };

            const actualizada = await citasService.cambiarEstado(cita.id, datos);

            // Criterio 5: se refleja sin recargar. Y se reordena, porque reprogramar mueve la fecha.
            setCitas((previas) => previas.map((item) => (item.id === actualizada.id ? actualizada : item)).sort((a, b) => (a.fechaHora ?? '').localeCompare(b.fechaHora ?? '')));
            // La Lista tiene su propia página: se actualiza en memoria si la cita está en ella, o se recarga.
            setCitasLista((previas) => previas.map((item) => (item.id === actualizada.id ? actualizada : item)));

            toast.current?.show({ severity: 'success', summary: MENSAJE_ESTADO_ACTUALIZADO, detail: `${actualizada.codigo} — ${actualizada.estado}`, life: 3000 });
            cerrarCambioDeEstado();
        } catch (error) {
            /*
             * El rechazo de la transición (criterio 4) y el del solapamiento llegan como 409 con
             * su literal, así que se muestran tal cual. El diálogo **sigue abierto**: el usuario
             * puede elegir otra fecha sin volver a empezar.
             */
            mostrarError(error, MENSAJE_ESTADO_FALLIDO);
        } finally {
            setCambiandoEstado(false);
        }
    };

    const abrirCambioDeEstado = (cita: Cita, estado: { id: number; nombre: string }) => {
        setCambioDeEstado({ cita, estado });
        setMotivo('');
        // Al reprogramar se propone la fecha actual como punto de partida, no una en blanco.
        setNuevaFecha(estado.nombre.toLowerCase() === 'reprogramada' && cita.fechaHora ? new Date(cita.fechaHora) : null);
        setErrorMotivo(null);
        setErrorNuevaFecha(null);
    };

    const cerrarCambioDeEstado = () => {
        setCambioDeEstado(null);
        setErrorMotivo(null);
        setErrorNuevaFecha(null);
    };

    /**
     * Criterio 3: cancelar **pide confirmación con el literal** y después el motivo. Los otros
     * cinco estados van directo a su diálogo —o se aplican, si no piden nada—.
     *
     * Todo el trabajo va dentro de `accept`: cancelar la confirmación no dispara nada.
     */
    const elegirEstado = (cita: Cita, estado: { id: number; nombre: string }) => {
        const destino = estado.nombre.toLowerCase();

        if (destino === 'cancelada') {
            confirmDialog({
                message: CONFIRMAR_CANCELACION,
                header: 'Cancelar cita',
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: 'Continuar',
                rejectLabel: 'Volver',
                acceptClassName: 'p-button-danger',
                accept: () => abrirCambioDeEstado(cita, estado)
            });
            return;
        }

        abrirCambioDeEstado(cita, estado);
    };

    /* --- render --- */

    const alPaginarLista = (evento: DataTablePageEvent) => {
        setPrimeraFilaLista(evento.first);
        setTamanioPaginaLista(evento.rows);
    };

    const alOrdenarLista = (evento: DataTableSortEvent) => {
        setCampoOrdenLista(evento.sortField || undefined);
        setDireccionOrdenLista(evento.sortOrder === -1 ? -1 : 1);
        setPrimeraFilaLista(0);
    };

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : rango === 'todo' ? MENSAJE_SIN_CITAS : MENSAJE_SIN_CITAS_EN_RANGO;

    /**
     * Las transiciones que se ofrecen salen de `transicionesDe`, que es **espejo** de la tabla
     * de `sp_Citas_ValidarTransicion`. Están duplicadas a propósito: la del procedimiento es la
     * que manda —un `PATCH` a mano recibe un 409— y ésta sólo evita ofrecer lo que va a fallar.
     *
     * Una cita terminal no muestra botón: no tiene ninguna transición válida.
     */
    const columnaAcciones = (cita: Cita) => {
        const disponibles = transicionesDe(cita.estado)
            .map((nombre) => catalogos.estados.find((estado) => estado.nombre === nombre))
            .filter((estado): estado is (typeof catalogos.estados)[number] => Boolean(estado));

        if (!puedeCambiarEstado || esTerminal(cita.estado) || disponibles.length === 0) {
            return (
                <span className="text-500 text-sm">
                    {esTerminal(cita.estado) ? 'Sin cambios posibles' : ''}
                </span>
            );
        }

        return (
            <div className="flex flex-wrap gap-1 justify-content-end">
                {disponibles.map((estado) => (
                    <Button
                        key={estado.id}
                        label={estado.nombre}
                        size="small"
                        text
                        severity={estado.nombre.toLowerCase() === 'cancelada' ? 'danger' : 'secondary'}
                        onClick={() => elegirEstado(cita, estado)}
                    />
                ))}
            </div>
        );
    };

    /**
     * Criterio 2: los tres filtros. Van al servidor —ver `rangoDeFechas`— y las dos vistas se
     * actualizan solas porque las dos leen del mismo estado.
     *
     * El buscador de texto **sí** es del cliente: el criterio 2 pide filtrar por rango, mecánico y
     * estado, y no por texto. Dejarlo del lado del cliente conserva el «sin acentos» gratis de
     * PrimeReact, que se perdería en el servidor por lo del *collation* (#42).
     */
    const barraDeFiltros = (
        <div className="flex flex-column gap-3 mb-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <div className="flex align-items-center gap-2">
                    <h5 className="m-0">Agenda de citas</h5>
                    {soloLectura && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
                </div>
                {!soloLectura && <Button label="Nueva" icon="pi pi-plus" onClick={abrirNuevo} />}
            </div>

            <div className="flex flex-wrap gap-2 align-items-center">
                <SelectButton
                    value={rango}
                    options={RANGOS_DE_AGENDA.map((item) => ({ label: item.etiqueta, value: item.clave }))}
                    onChange={(e) => e.value && setRango(e.value as ClaveDeRango)}
                    allowEmpty={false}
                />

                {/* `showClear` es la única forma de volver a «todos» sin recargar la página. */}
                <Dropdown
                    value={empleadoFiltrado}
                    options={catalogos.mecanicos}
                    optionLabel="nombre"
                    optionValue="id"
                    filter
                    showClear
                    placeholder="Todos los mecánicos"
                    onChange={(e) => setEmpleadoFiltrado((e.value as number) ?? null)}
                    className="w-full sm:w-14rem"
                />

                <Dropdown
                    value={estadoFiltrado}
                    options={catalogos.estados}
                    optionLabel="nombre"
                    optionValue="id"
                    showClear
                    placeholder="Todos los estados"
                    onChange={(e) => setEstadoFiltrado((e.value as number) ?? null)}
                    className="w-full sm:w-12rem"
                />

                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>

                <span className="text-500 text-sm ml-auto">
                    {citas.length} {citas.length === 1 ? 'cita' : 'citas'}
                </span>
            </div>
        </div>
    );

    /**
     * El buscador de texto se aplica **en el cliente**, sobre lo que el servidor ya filtró. La
     * vista de calendario no usa `DataTable`, así que necesita la lista filtrada a mano — y la
     * lista usa el mismo array para que las dos vistas coincidan siempre (criterio 2).
     */
    const citasVisibles = useMemo(() => {
        const texto = filtro.trim().toLowerCase();

        if (!texto) {
            return citas;
        }

        const sinAcentos = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const buscado = sinAcentos(texto);

        return citas.filter((cita) =>
            [cita.codigo, cita.clienteNombre, cita.placa, cita.servicio, cita.empleadoNombre, cita.estado]
                .filter((campo): campo is string => Boolean(campo))
                .some((campo) => sinAcentos(campo).includes(buscado))
        );
    }, [citas, filtro]);

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label="Cancelar" severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />
        </div>
    );

    const error = (campo: keyof Errores) => errores[campo] && <small className="p-error block mt-1">{errores[campo]}</small>;

    /** El texto del desplegable de vehículos, y el aviso cuando el cliente no tiene ninguno. */
    const marcadorDeVehiculos = !clienteId ? 'Elija un cliente primero' : cargandoVehiculos ? 'Cargando...' : vehiculos.length === 0 ? 'Sin vehículos activos' : 'Seleccione';

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />

                    {errorDeCarga && (
                        <Message
                            severity="error"
                            className="w-full mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center justify-content-between gap-3 w-full">
                                    <span>{errorDeCarga}</span>
                                    <Button label="Reintentar" icon="pi pi-refresh" size="small" onClick={cargar} loading={cargando} />
                                </div>
                            }
                        />
                    )}

                    {barraDeFiltros}

                    {/*
                      * Criterio 1: calendario **y** lista. Las dos leen de `citasVisibles`, así que
                      * el criterio 2 —«actualizar ambas vistas»— sale solo: no hay dos estados que
                      * sincronizar.
                      */}
                    <TabView activeIndex={vista} onTabChange={(e) => setVista(e.index)}>
                        <TabPanel header="Calendario" leftIcon="pi pi-calendar mr-2">
                            {cargando ? <p className="text-500 text-center p-4">Cargando la agenda...</p> : <AgendaDeCitas citas={citasVisibles} onSeleccionar={setDetalleDe} mensajeVacio={mensajeDeGrillaVacia} />}
                        </TabPanel>

                        <TabPanel header="Lista" leftIcon="pi pi-list mr-2">
                    <DataTable
                        value={citasLista}
                        loading={cargandoLista || permisos.cargando}
                        dataKey="id"
                        /*
                         * #292 (RF-078/TRV-03): lazy de verdad — la Lista pagina contra
                         * `sp_Citas_Listar` en la base, aparte del Calendario (que sigue trayendo
                         * el rango completo sin paginar; ver el comentario de `citasLista` arriba).
                         */
                        lazy
                        paginator
                        first={primeraFilaLista}
                        rows={tamanioPaginaLista}
                        totalRecords={totalLista}
                        onPage={alPaginarLista}
                        onSort={alOrdenarLista}
                        sortField={campoOrdenLista}
                        sortOrder={direccionOrdenLista}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(e) => setDetalleDe(e.value as Cita)}
                        /*
                         * Criterio 3: la fila de una cita cancelada o con cliente ausente se
                         * atenúa. El tag ya distingue el estado, pero el criterio pide diferenciar
                         * **la cita** — y en una lista de veinte filas un tag entre otros se pierde.
                         */
                        rowClassName={(cita: Cita) => (esCitaInactiva(cita.estado) ? 'surface-100 text-500' : '')}
                    >
                        <Column field="codigo" header="Código" style={{ width: '11rem' }} />
                        <Column
                            field="fechaHora"
                            header="Fecha y hora"
                            sortable
                            style={{ width: '15rem' }}
                            body={(c: Cita) => (
                                <span>
                                    {enFechaHora(c.fechaHora)}
                                    <span className="text-500"> – {horaDeFin(c.fechaHora, c.duracionEstimadaMin)}</span>
                                </span>
                            )}
                        />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column header="Vehículo" body={(c: Cita) => `${c.placa}${c.marca ? ` — ${c.marca} ${c.modelo ?? ''}`.trimEnd() : ''}`} />
                        <Column field="servicio" header="Servicio" />
                        <Column field="empleadoNombre" header="Mecánico" style={{ width: '11rem' }} />
                        <Column
                            field="duracionEstimadaMin"
                            header="Duración"
                            align="right"
                            style={{ width: '8rem' }}
                            body={(c: Cita) => (c.duracionEstimadaMin === null ? <span className="text-500">—</span> : `${c.duracionEstimadaMin} min`)}
                        />
                        <Column
                            field="estado"
                            header="Estado"
                            sortable
                            style={{ width: '10rem' }}
                            body={(c: Cita) => <Tag value={c.estado ?? '—'} severity={severidadDeEstado(c.estado)} />}
                        />
                        <Column header="Cambiar estado" body={columnaAcciones} style={{ width: '22rem' }} />
                    </DataTable>
                        </TabPanel>
                    </TabView>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header="Nueva cita" footer={pieDelDialogo} modal style={{ width: '48rem' }} breakpoints={{ '960px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            <div className="field col-12 md:col-6">
                                <label htmlFor="clienteId">Cliente *</label>
                                <Dropdown
                                    inputId="clienteId"
                                    value={clienteId}
                                    options={clientesDisponibles}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder={clientesDisponibles.length === 0 ? 'Sin clientes disponibles' : 'Seleccione'}
                                    onChange={(e) => setClienteId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.clienteId })}
                                />
                                {error('clienteId')}
                            </div>

                            {/*
                              * Criterio 2: sólo los vehículos del cliente elegido, y sólo los
                              * activos. El desplegable está deshabilitado sin cliente — ofrecer
                              * todos y dejar elegir uno de otro cliente es lo que el criterio
                              * evita, y el procedimiento además lo rechaza.
                              */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="vehiculoId">Vehículo *</label>
                                <Dropdown
                                    inputId="vehiculoId"
                                    value={vehiculoId}
                                    options={vehiculos}
                                    optionLabel="placa"
                                    optionValue="id"
                                    filter
                                    disabled={!clienteId || cargandoVehiculos}
                                    placeholder={marcadorDeVehiculos}
                                    onChange={(e) => setVehiculoId(e.value as number)}
                                    itemTemplate={(vehiculo: Vehiculo) => (
                                        <span>
                                            {vehiculo.placa}
                                            <span className="text-500"> — {vehiculo.marca} {vehiculo.modelo}</span>
                                        </span>
                                    )}
                                    className={classNames('w-full', { 'p-invalid': errores.vehiculoId })}
                                />
                                {error('vehiculoId')}
                                {clienteId && !cargandoVehiculos && vehiculos.length === 0 && <small className="text-orange-500 block mt-1">{SIN_VEHICULOS_DEL_CLIENTE}</small>}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="fechaHora">Fecha y hora *</label>
                                <Calendar
                                    inputId="fechaHora"
                                    value={fechaHora}
                                    onChange={(e) => setFechaHora((e.value as Date) ?? null)}
                                    showTime
                                    hourFormat="24"
                                    stepMinute={15}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                    className={classNames('w-full', { 'p-invalid': errores.fechaHora })}
                                />
                                {error('fechaHora')}
                            </div>

                            {/*
                              * La duración: la columna admite NULL pero la API la exige, porque
                              * el #51 la necesita para calcular solapamientos. Se propone un
                              * valor para que el usuario no tenga que pensarlo.
                              */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="duracionEstimadaMin">Duración estimada (min) *</label>
                                <InputNumber
                                    inputId="duracionEstimadaMin"
                                    value={duracionEstimadaMin}
                                    onValueChange={(e) => setDuracionEstimadaMin(e.value ?? null)}
                                    min={5}
                                    max={DURACION_MAXIMA}
                                    step={15}
                                    showButtons
                                    className={classNames('w-full', { 'p-invalid': errores.duracionEstimadaMin })}
                                />
                                {error('duracionEstimadaMin')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="servicioId">Servicio solicitado *</label>
                                <Dropdown
                                    inputId="servicioId"
                                    value={servicioId}
                                    options={catalogos.servicios}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder="Seleccione"
                                    onChange={(e) => setServicioId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.servicioId })}
                                />
                                {error('servicioId')}
                            </div>

                            {/* «Mecánico o área asignada» (criterio 1): se muestra la especialidad. */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="empleadoAsignadoId">Mecánico asignado *</label>
                                <Dropdown
                                    inputId="empleadoAsignadoId"
                                    value={empleadoAsignadoId}
                                    options={catalogos.mecanicos}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder={catalogos.mecanicos.length === 0 ? 'Sin mecánicos disponibles' : 'Seleccione'}
                                    onChange={(e) => setEmpleadoAsignadoId(e.value as number)}
                                    /*
                                     * El tipo va por `OpcionDeCita` y no por una forma escrita a mano acá: la
                                     * anotación inline anterior declaraba `especialidad`, que la API dejó de
                                     * mandar en la fase 2, y al no ser el tipo real `tsc` no podía avisarlo —
                                     * el puesto simplemente no aparecía.
                                     */
                                    itemTemplate={(mecanico: OpcionDeCita) => (
                                        <span>
                                            {mecanico.nombre}
                                            {mecanico.puesto && <span className="text-500"> — {mecanico.puesto}</span>}
                                        </span>
                                    )}
                                    className={classNames('w-full', { 'p-invalid': errores.empleadoAsignadoId })}
                                />
                                {error('empleadoAsignadoId')}
                            </div>

                            {/*
                              * #51. El aviso de disponibilidad: informa, **no bloquea**. La regla
                              * la impone el servidor y el guardado recibe un 409 si hay conflicto
                              * — deshabilitar el botón acá dejaría la pantalla más restrictiva
                              * que la API por un aviso que puede estar desactualizado.
                              *
                              * Y dice lo que el criterio 5 reconoce: **no hay tabla de espacios**,
                              * así que esto valida sólo la agenda del mecánico.
                              */}
                            {(consultandoDisponibilidad || disponibilidad) && (
                                <div className="field col-12">
                                    {consultandoDisponibilidad && (
                                        <small className="text-500">
                                            <i className="pi pi-spin pi-spinner mr-1" />
                                            Verificando la agenda del mecánico...
                                        </small>
                                    )}

                                    {!consultandoDisponibilidad && disponibilidad?.disponible && (
                                        <Message severity="success" className="w-full" text={`${MENSAJE_HORARIO_LIBRE} ${AVISO_SIN_ESPACIOS}`} />
                                    )}

                                    {!consultandoDisponibilidad && disponibilidad && !disponibilidad.disponible && (
                                        <Message
                                            severity="warn"
                                            className="w-full"
                                            content={
                                                <div className="flex flex-column gap-1">
                                                    <span>{MENSAJE_MECANICO_OCUPADO}</span>
                                                    {disponibilidad.conflictos.map((conflicto) => (
                                                        <small key={conflicto.id}>
                                                            {conflicto.codigo} — {conflicto.clienteNombre} ({conflicto.placa}), {enFechaHora(conflicto.fechaHora)}, {conflicto.duracionEstimadaMin} min ({conflicto.estado})
                                                        </small>
                                                    ))}
                                                </div>
                                            }
                                        />
                                    )}
                                </div>
                            )}

                            <div className="field col-12">
                                <label htmlFor="observaciones">Observaciones</label>
                                <InputTextarea id="observaciones" value={observaciones} maxLength={300} rows={3} onChange={(e) => setObservaciones(e.target.value)} className="w-full" autoResize />
                            </div>

                            {/*
                              * El criterio 1 pide «estado» entre los campos del diálogo, pero el
                              * criterio 4 dice que la cita nace en 'Programada'. Se **muestra**
                              * —el usuario tiene que saber en qué estado va a quedar— y no se
                              * elige: el estado lo pone el procedimiento y el #50 es el que lo
                              * cambia, desde la grilla.
                              */}
                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <Tag value={ESTADO_INICIAL} severity={severidadDeEstado(ESTADO_INICIAL)} />
                                    <small className="text-500">Toda cita nueva se registra en este estado. Se cambia después desde la lista.</small>
                                </div>
                            </div>
                        </div>
                    </Dialog>

                    {/*
                      * Criterio 4: el detalle de la cita, con **las acciones según permisos**.
                      *
                      * `citas/cancelar` habilita los cambios de estado. Si falta, el detalle es de
                      * sólo lectura y lo dice — mostrar botones que van a dar 403 es peor que no
                      * mostrarlos, y la regla real la impone el guard de la API.
                      */}
                    <Dialog
                        visible={detalleDe !== null}
                        onHide={() => setDetalleDe(null)}
                        header={detalleDe ? `Cita ${detalleDe.codigo}` : 'Detalle'}
                        modal
                        style={{ width: '34rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                    >
                        {detalleDe && (
                            <div className="flex flex-column gap-3 pt-2">
                                <div className="flex align-items-center gap-2 flex-wrap">
                                    <Tag value={detalleDe.estado ?? '—'} severity={severidadDeEstado(detalleDe.estado)} />
                                    {esCitaInactiva(detalleDe.estado) && <small className="text-500">Esta cita no se va a atender.</small>}
                                </div>

                                {/* Los seis datos del criterio 1, otra vez, en formato de ficha. */}
                                <div className="flex flex-column gap-2">
                                    <div>
                                        <span className="text-500 text-sm block">Fecha y hora</span>
                                        <span>
                                            {enFechaHora(detalleDe.fechaHora)} – {horaDeFin(detalleDe.fechaHora, detalleDe.duracionEstimadaMin)}
                                            <span className="text-500"> ({detalleDe.duracionEstimadaMin ?? 60} min)</span>
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-500 text-sm block">Cliente</span>
                                        <span>{detalleDe.clienteNombre}</span>
                                    </div>
                                    <div>
                                        <span className="text-500 text-sm block">Vehículo</span>
                                        <span>
                                            {detalleDe.placa}
                                            {detalleDe.marca && <span className="text-500"> — {detalleDe.marca} {detalleDe.modelo}</span>}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-500 text-sm block">Servicio</span>
                                        <span>{detalleDe.servicio ?? '—'}</span>
                                    </div>
                                    <div>
                                        <span className="text-500 text-sm block">Mecánico</span>
                                        <span>
                                            {detalleDe.empleadoNombre ?? '—'}
                                            {detalleDe.puesto && <span className="text-500"> — {detalleDe.puesto}</span>}
                                        </span>
                                    </div>
                                    {detalleDe.observaciones && (
                                        <div>
                                            <span className="text-500 text-sm block">Observaciones</span>
                                            <span>{detalleDe.observaciones}</span>
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <span className="text-500 text-sm block mb-2">Acciones</span>
                                    {(() => {
                                        /*
                                         * Las mismas transiciones que ofrece la grilla, con la misma
                                         * tabla espejo. Al elegir una, el detalle se cierra y se abre
                                         * el diálogo del cambio —que es donde se piden la fecha o el
                                         * motivo—: dos diálogos superpuestos serían ilegibles.
                                         */
                                        if (!puedeCambiarEstado) {
                                            return <small className="text-500">No tiene permiso para cambiar el estado de las citas.</small>;
                                        }

                                        const disponibles = transicionesDe(detalleDe.estado)
                                            .map((nombre) => catalogos.estados.find((estado) => estado.nombre === nombre))
                                            .filter((estado): estado is (typeof catalogos.estados)[number] => Boolean(estado));

                                        if (disponibles.length === 0) {
                                            return <small className="text-500">Esta cita está en un estado final y no admite más cambios.</small>;
                                        }

                                        return (
                                            <div className="flex flex-wrap gap-2">
                                                {disponibles.map((estado) => (
                                                    <Button
                                                        key={estado.id}
                                                        label={estado.nombre}
                                                        size="small"
                                                        outlined
                                                        severity={estado.nombre.toLowerCase() === 'cancelada' ? 'danger' : 'secondary'}
                                                        onClick={() => {
                                                            const cita = detalleDe;
                                                            setDetalleDe(null);
                                                            elegirEstado(cita, estado);
                                                        }}
                                                    />
                                                ))}
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>
                        )}
                    </Dialog>

                    {/*
                      * El diálogo del cambio de estado. Sólo dos de los seis estados piden un
                      * dato —la fecha al reprogramar, el motivo al cancelar— así que el diálogo
                      * muestra lo que corresponda y para los otros cuatro es una confirmación
                      * con el estado de origen y destino a la vista.
                      */}
                    <Dialog
                        visible={cambioDeEstado !== null}
                        onHide={cerrarCambioDeEstado}
                        header={cambioDeEstado ? `Cambiar a "${cambioDeEstado.estado.nombre}"` : 'Cambiar estado'}
                        footer={
                            <div className="flex justify-content-end gap-2">
                                <Button label="Cancelar" severity="secondary" outlined onClick={cerrarCambioDeEstado} disabled={cambiandoEstado} />
                                <Button label="Aplicar" icon="pi pi-check" onClick={aplicarCambioDeEstado} loading={cambiandoEstado} />
                            </div>
                        }
                        modal
                        style={{ width: '32rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                    >
                        {cambioDeEstado && (
                            <div className="flex flex-column gap-3 pt-2">
                                <div className="flex align-items-center gap-2 flex-wrap">
                                    <span className="font-medium">{cambioDeEstado.cita.codigo}</span>
                                    <Tag value={cambioDeEstado.cita.estado ?? '—'} severity={severidadDeEstado(cambioDeEstado.cita.estado)} />
                                    <i className="pi pi-arrow-right text-500" />
                                    <Tag value={cambioDeEstado.estado.nombre} severity={severidadDeEstado(cambioDeEstado.estado.nombre)} />
                                </div>

                                {/* Criterio 2: la nueva fecha, y la disponibilidad la valida la API. */}
                                {cambioDeEstado.estado.nombre.toLowerCase() === 'reprogramada' && (
                                    <div>
                                        <label htmlFor="nuevaFecha" className="block mb-2">
                                            Nueva fecha y hora *
                                        </label>
                                        <Calendar
                                            inputId="nuevaFecha"
                                            value={nuevaFecha}
                                            onChange={(e) => setNuevaFecha((e.value as Date) ?? null)}
                                            showTime
                                            hourFormat="24"
                                            stepMinute={15}
                                            dateFormat="dd/mm/yy"
                                            showIcon
                                            className={classNames('w-full', { 'p-invalid': errorNuevaFecha })}
                                        />
                                        {errorNuevaFecha && <small className="p-error block mt-1">{errorNuevaFecha}</small>}
                                        <small className="text-500 block mt-1">Se verifica que el mecánico esté libre en ese horario.</small>
                                    </div>
                                )}

                                {/* Criterio 3: el motivo. Se anexa a las observaciones de la cita. */}
                                {cambioDeEstado.estado.nombre.toLowerCase() === 'cancelada' && (
                                    <div>
                                        <label htmlFor="motivo" className="block mb-2">
                                            Motivo de la cancelación *
                                        </label>
                                        <InputTextarea
                                            id="motivo"
                                            value={motivo}
                                            maxLength={200}
                                            rows={3}
                                            onChange={(e) => setMotivo(e.target.value)}
                                            className={classNames('w-full', { 'p-invalid': errorMotivo })}
                                            autoResize
                                            autoFocus
                                        />
                                        {errorMotivo && <small className="p-error block mt-1">{errorMotivo}</small>}
                                        <small className="text-500 block mt-1">Queda en las observaciones de la cita y en la bitácora.</small>
                                    </div>
                                )}
                            </div>
                        )}
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default CitasPage;
