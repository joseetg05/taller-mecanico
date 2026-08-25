'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
import { Timeline } from 'primereact/timeline';
import { DataTable, DataTablePageEvent, DataTableSortEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Divider } from 'primereact/divider';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { MultiSelect } from 'primereact/multiselect';
import { SelectButton } from 'primereact/selectbutton';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CambiosDeDiagnostico, Diagnostico, DiagnosticoNuevo, EventoDeDiagnostico, OpcionDeCita, Recepcion } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_EXISTENCIA_INSUFICIENTE,
    ClaveDeRangoDeDiagnosticos,
    MENSAJE_CONSULTA_FALLIDA,
    RANGOS_DE_DIAGNOSTICOS,
    codigoDeDiagnostico,
    AVISO_PRECIOS_CORTO,
    AVISO_PRECIOS_VIGENTES,
    ESTADO_INICIAL,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    CONFIRMAR_APROBACION,
    DETALLE_APROBACION,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_APROBACION_FALLIDA,
    MENSAJE_APROBADO,
    MENSAJE_ESTADO_ACTUALIZADO,
    MENSAJE_MOTIVO_DE_RECHAZO_REQUERIDO,
    MENSAJE_RECHAZO_FALLIDO,
    MENSAJE_RECHAZO_REGISTRADO,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_SIN_DIAGNOSTICOS,
    SIN_HISTORIAL,
    SIN_REPUESTOS,
    SIN_SERVICIOS,
    esAprobable,
    esEditable,
    esRechazable,
    transicionesDe,
    costoEstimadoSugerido,
    severidadDeEstado
} from '../../../data/diagnosticos';
import { CATALOGOS_DE_DIAGNOSTICOS } from '../../../data/diagnosticos-semilla';
import { ErrorDeNegocio, ErrorHttp, citasService, diagnosticosService, recepcionesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

type Errores = Partial<Record<'recepcionId' | 'empleadoResponsableId' | 'problemasEncontrados', string>>;

/** Un renglón de repuesto en el formulario, antes de guardarse. */
interface RenglonDeRepuesto {
    productoId: number;
    cantidad: number;
}

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

const TAMANIO_INICIAL = 10;

/** El SP entiende `campo` y `campo_desc`; la grilla manda 1 o -1. */
const CAMPOS_ORDENABLES: Record<string, string> = { fechaHora: 'fecha', clienteNombre: 'cliente', estado: 'estado' };

const ordenParaLaApi = (campo: string | undefined, direccion: number | undefined | null): string | undefined => {
    const base = campo ? CAMPOS_ORDENABLES[campo] : undefined;

    if (!base) {
        return undefined;
    }

    return direccion === -1 ? `${base}_desc` : base;
};

const DiagnosticosPage = () => {
    const [diagnosticos, setDiagnosticos] = useState<Diagnostico[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /*
     * #292 (RF-078/TRV-03): la grilla es lazy — búsqueda, orden y paginación los resuelve
     * `sp_Diagnosticos_Listar` en la base, no un `paginator` en memoria sobre la lista completa
     * (crítico acá: el rango por omisión es «todo», que antes traía todos los diagnósticos).
     */
    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(TAMANIO_INICIAL);
    const [campoOrden, setCampoOrden] = useState<string | undefined>('fechaHora');
    const [direccionOrden, setDireccionOrden] = useState<1 | -1>(-1);
    const [busqueda, setBusqueda] = useState('');

    /* --- #59: los filtros del criterio 2, que van al servidor --- */

    /**
     * Como las citas (#52) y a diferencia de usuarios/roles/clientes/vehículos: los diagnósticos
     * crecen sin techo y el criterio pide **rango de fechas**, que es justo el filtro que evita
     * traerlos todos.
     */
    const [rango, setRango] = useState<ClaveDeRangoDeDiagnosticos>('todo');
    const [estadoFiltrado, setEstadoFiltrado] = useState<number | null>(null);
    const [empleadoFiltrado, setEmpleadoFiltrado] = useState<number | null>(null);

    const [recepciones, setRecepciones] = useState<Recepcion[]>([]);
    const [mecanicos, setMecanicos] = useState<OpcionDeCita[]>([]);
    /**
     * Los estados **con los ids de la base**, no los de la semilla del front.
     *
     * La semilla los numera 1..5 y la base los tiene en 3..7 —los `IDENTITY` que quedaron al
     * sembrarlos—, así que usarla acá hacía que el filtro del criterio 2 consultara un estado
     * distinto del elegido y que los botones de transición mandaran el id equivocado.
     */
    const [estados, setEstados] = useState<{ id: number; nombre: string; activo: boolean }[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [recepcionId, setRecepcionId] = useState<number | null>(null);
    const [empleadoResponsableId, setEmpleadoResponsableId] = useState<number | null>(null);
    const [problemasEncontrados, setProblemasEncontrados] = useState('');
    const [pruebasRealizadas, setPruebasRealizadas] = useState('');
    const [posiblesCausas, setPosiblesCausas] = useState('');
    const [recomendaciones, setRecomendaciones] = useState('');
    const [manoObraEstimadaHoras, setManoObraEstimadaHoras] = useState<number | null>(null);
    const [tiempoEstimadoReparacion, setTiempoEstimadoReparacion] = useState('');
    const [costoEstimado, setCostoEstimado] = useState<number | null>(null);
    /** Los ids de servicio elegidos. **Sin cantidad**: la tabla puente no la tiene. */
    const [serviciosElegidos, setServiciosElegidos] = useState<number[]>([]);
    const [repuestosElegidos, setRepuestosElegidos] = useState<RenglonDeRepuesto[]>([]);
    const [mecanicosElegidos, setMecanicosElegidos] = useState<number[]>([]);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    const [detalleDe, setDetalleDe] = useState<Diagnostico | null>(null);
    /**
     * #56. El diagnóstico en edición, o `null` cuando el diálogo es un alta. Sólo se puede editar en
     * `'Pendiente'` o `'En revisión'` — la regla la impone el servidor y esto sólo decide el botón.
     */
    const [editando, setEditando] = useState<Diagnostico | null>(null);
    /** #56, criterio 4: el «quién y cuándo», leído de la bitácora. */
    const [historial, setHistorial] = useState<EventoDeDiagnostico[]>([]);
    const [cargandoHistorial, setCargandoHistorial] = useState(false);
    const [cambiandoEstado, setCambiandoEstado] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('diagnosticos');
    const soloLectura = !permisos.tiene('diagnosticos/registrar');
    /**
     * `diagnosticos/modificar` **no existía en el catálogo**: la agregó el #55 (§2.d) justamente para
     * que el #56 la tuviera. Es la que habilita la edición y el cambio de estado.
     */
    const puedeModificar = permisos.tiene('diagnosticos/modificar');
    /**
     * #57, criterio 1. **`diagnosticos/aprobar` ya estaba en el catálogo** (#22) — es uno de los pocos
     * permisos «de acción» del proyecto. Lo tienen `Administrador` y `Supervisor`.
     *
     * Las dos mitades del criterio: **esconder el botón** (esto) y que **la API rechace con 403**. La
     * segunda es la que manda.
     */
    const puedeAprobar = permisos.tiene('diagnosticos/aprobar');
    const [aprobando, setAprobando] = useState(false);

    /**
     * #58. `diagnosticos/rechazar` es una clave **nueva** que ese tiquete agregó: no se reusó
     * `aprobar` porque **aprobar y rechazar no son la misma capacidad** —la historia de usuario pone
     * el rechazo en el Recepcionista y la aprobación en el Supervisor—.
     */
    const puedeRechazar = permisos.tiene('diagnosticos/rechazar');
    const [rechazando, setRechazando] = useState(false);
    /** El diagnóstico cuyo rechazo se está registrando, o `null`. */
    const [rechazandoDe, setRechazandoDe] = useState<Diagnostico | null>(null);
    const [motivoDeRechazo, setMotivoDeRechazo] = useState('');
    const [errorMotivoDeRechazo, setErrorMotivoDeRechazo] = useState<string | null>(null);

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 5000 });
    };

    /**
     * El rango elegido, como el par cerrado-abierto que el procedimiento espera. Misma convención que
     * el #52: `>= desde`, `< hasta`.
     *
     * Acá el rango va **hacia atrás** —«últimos 30 días»— y no hacia adelante como en la agenda: un
     * diagnóstico es un hecho que ya pasó, una cita es algo que va a pasar.
     */
    const rangoDeFechas = useMemo((): { desde?: string; hasta?: string } => {
        const dias = RANGOS_DE_DIAGNOSTICOS.find((item) => item.clave === rango)?.dias ?? 0;

        if (dias === 0) {
            return {};
        }

        const hasta = new Date();
        hasta.setHours(0, 0, 0, 0);
        hasta.setDate(hasta.getDate() + 1);

        const desde = new Date(hasta);
        desde.setDate(desde.getDate() - dias);

        return { desde: desde.toISOString(), hasta: hasta.toISOString() };
    }, [rango]);

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            const pagina = await diagnosticosService.listarPaginado({
                ...rangoDeFechas,
                estadoDiagnosticoId: estadoFiltrado ?? undefined,
                empleadoId: empleadoFiltrado ?? undefined,
                busqueda: busqueda || undefined,
                pagina: Math.floor(primeraFila / tamanioPagina) + 1,
                tamanioPagina,
                orden: ordenParaLaApi(campoOrden, direccionOrden) as never
            });
            setDiagnosticos(pagina.items);
            setTotal(pagina.total);
        } catch (error) {
            setDiagnosticos([]);
            setTotal(0);
            // Criterio 5 del #59: el literal de la consulta.
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CONSULTA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    /** Criterio 2: al cambiar cualquier filtro se recarga desde el servidor. */
    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rango, estadoFiltrado, empleadoFiltrado, primeraFila, tamanioPagina, campoOrden, direccionOrden, busqueda]);

    // La búsqueda espera a que la persona deje de escribir antes de pegarle a la API.
    useEffect(() => {
        const temporizador = setTimeout(() => {
            setBusqueda(filtro.trim());
            setPrimeraFila(0);
        }, 350);

        return () => clearTimeout(temporizador);
    }, [filtro]);

    /**
     * Las recepciones y los mecánicos, **en peticiones separadas**: piden permisos de módulos
     * distintos, así que un 403 en uno no puede tumbar el otro (lección del #34).
     *
     * Los mecánicos salen de `citasService.listarCatalogos()`: es la misma lista de empleados
     * activos con especialidad, y duplicarla sería tener dos que se desincronizan.
     */
    useEffect(() => {
        if (permisos.cargando) {
            return;
        }

        /*
         * Los mecánicos se piden **siempre**, también en modo lectura: desde el #59 alimentan el
         * filtro del criterio 2, que un usuario de sólo lectura tiene todo el derecho de usar. Es el
         * mismo ajuste que el #46 hizo con los clientes y el #52 con los catálogos de citas.
         */
        citasService
            .listarCatalogos()
            .then((catalogos) => setMecanicos(catalogos.mecanicos))
            .catch(() => setMecanicos([]));

        diagnosticosService
            .listarEstadosDeDiagnostico()
            .then(setEstados)
            .catch(() => setEstados([]));

        // Las recepciones son sólo para el diálogo de alta.
        if (!soloLectura) {
            recepcionesService
                .listar()
                .then(setRecepciones)
                .catch(() => setRecepciones([]));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permisos.cargando, soloLectura]);

    /*
     * Los catálogos de servicios y repuestos salen del mock incluso contra la API.
     *
     * Es deliberado y transitorio: **`Servicios` y `Productos` no tienen tiquete de administración
     * en esta fase** —el #49 y el #55 los siembran— así que no hay endpoint que los liste. Cuando
     * exista, esto se cambia por una llamada y nada más. La semilla replica los mismos nombres,
     * códigos y precios que los procedimientos siembran, así que los ids coinciden.
     */
    const catalogoDeServicios = CATALOGOS_DE_DIAGNOSTICOS.servicios;
    const catalogoDeRepuestos = CATALOGOS_DE_DIAGNOSTICOS.repuestos;

    /** Las líneas elegidas, resueltas contra el catálogo, para el subtotal y los avisos. */
    const serviciosResueltos = useMemo(
        () => serviciosElegidos.map((id) => catalogoDeServicios.find((servicio) => servicio.id === id)).filter((servicio): servicio is (typeof catalogoDeServicios)[number] => Boolean(servicio)),
        [serviciosElegidos, catalogoDeServicios]
    );

    const repuestosResueltos = useMemo(
        () =>
            repuestosElegidos
                .map((renglon) => {
                    const producto = catalogoDeRepuestos.find((item) => item.id === renglon.productoId);

                    return producto ? { ...producto, cantidad: renglon.cantidad } : null;
                })
                .filter((item): item is NonNullable<typeof item> => item !== null),
        [repuestosElegidos, catalogoDeRepuestos]
    );

    /**
     * El costo estimado **sugerido**: los precios vigentes del catálogo. Se propone en el campo pero
     * el usuario lo puede corregir — el criterio 1 lo pide como campo del formulario, y hay costos
     * que no salen de estas dos listas (grúa, insumos, terceros).
     */
    const sugerido = useMemo(
        () =>
            costoEstimadoSugerido(
                serviciosResueltos.map((servicio) => ({ precioVigente: servicio.precioBase })),
                repuestosResueltos.map((repuesto) => ({ precioVigente: repuesto.precioVenta, cantidad: repuesto.cantidad }))
            ),
        [serviciosResueltos, repuestosResueltos]
    );

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setEditando(null);
        setRecepcionId(null);
        setEmpleadoResponsableId(null);
        setProblemasEncontrados('');
        setPruebasRealizadas('');
        setPosiblesCausas('');
        setRecomendaciones('');
        setManoObraEstimadaHoras(null);
        setTiempoEstimadoReparacion('');
        setCostoEstimado(null);
        setServiciosElegidos([]);
        setRepuestosElegidos([]);
        setMecanicosElegidos([]);
        setErrores({});
        setDialogoVisible(true);
    };

    /**
     * #56, criterio 1: precarga todo para editar. La recepción **no se puede cambiar** —un
     * diagnóstico pertenece a la recepción que lo originó— así que el campo queda deshabilitado.
     */
    const abrirEdicion = (diagnostico: Diagnostico) => {
        setEditando(diagnostico);
        setRecepcionId(diagnostico.recepcionId);
        setEmpleadoResponsableId(diagnostico.empleadoResponsableId);
        setProblemasEncontrados(diagnostico.problemasEncontrados ?? '');
        setPruebasRealizadas(diagnostico.pruebasRealizadas ?? '');
        setPosiblesCausas(diagnostico.posiblesCausas ?? '');
        setRecomendaciones(diagnostico.recomendaciones ?? '');
        setManoObraEstimadaHoras(diagnostico.manoObraEstimadaHoras);
        setTiempoEstimadoReparacion(diagnostico.tiempoEstimadoReparacion ?? '');
        setCostoEstimado(diagnostico.costoEstimado);
        setServiciosElegidos(diagnostico.servicios.map((servicio) => servicio.id));
        setRepuestosElegidos(diagnostico.repuestos.map((repuesto) => ({ productoId: repuesto.id, cantidad: repuesto.cantidad })));
        setMecanicosElegidos(diagnostico.mecanicos.filter((mecanico) => mecanico.id !== diagnostico.empleadoResponsableId).map((mecanico) => mecanico.id));
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
    };

    /** Criterio 5: el problema encontrado y el mecánico responsable. */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!recepcionId) {
            nuevos.recepcionId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!empleadoResponsableId) {
            nuevos.empleadoResponsableId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!problemasEncontrados.trim()) {
            nuevos.problemasEncontrados = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    const guardar = async () => {
        if (!validar() || !recepcionId || !empleadoResponsableId) {
            return;
        }

        setGuardando(true);

        try {
            const datos: DiagnosticoNuevo = {
                recepcionId,
                empleadoResponsableId,
                problemasEncontrados: problemasEncontrados.trim(),
                pruebasRealizadas: pruebasRealizadas.trim() || null,
                posiblesCausas: posiblesCausas.trim() || null,
                recomendaciones: recomendaciones.trim() || null,
                manoObraEstimadaHoras,
                tiempoEstimadoReparacion: tiempoEstimadoReparacion.trim() || null,
                // Si el usuario no lo tocó, se manda el sugerido: es lo que la pantalla mostró.
                costoEstimado: costoEstimado ?? (sugerido > 0 ? sugerido : null),
                servicios: serviciosElegidos.map((servicioId) => ({ servicioId })),
                repuestos: repuestosElegidos.filter((renglon) => renglon.cantidad > 0),
                /*
                 * El responsable **no** se manda acá: el procedimiento lo agrega solo a
                 * `MecanicosXDiagnosticos`. Mandarlo también sería redundante y el `UNION` del
                 * procedimiento lo deduplicaría igual.
                 */
                mecanicos: mecanicosElegidos.filter((id) => id !== empleadoResponsableId).map((empleadoId) => ({ empleadoId }))
            };

            if (editando) {
                /*
                 * Las tres listas **se mandan completas**: la API las reemplaza enteras y `[]` las
                 * vacía. Mandarlas siempre es lo correcto acá porque el formulario tiene el estado
                 * completo — lo que no se puede es mandarlas a medias.
                 *
                 * Sin `recepcionId`: un diagnóstico pertenece a la recepción que lo originó.
                 */
                const { recepcionId: _sinRecepcion, ...resto } = datos;
                const cambios: CambiosDeDiagnostico = {
                    ...resto,
                    problemasEncontrados: datos.problemasEncontrados,
                    pruebasRealizadas: pruebasRealizadas.trim(),
                    posiblesCausas: posiblesCausas.trim(),
                    recomendaciones: recomendaciones.trim(),
                    tiempoEstimadoReparacion: tiempoEstimadoReparacion.trim(),
                    manoObraEstimadaHoras: manoObraEstimadaHoras ?? undefined,
                    costoEstimado: (costoEstimado ?? (sugerido > 0 ? sugerido : null)) ?? undefined,
                    servicios: datos.servicios,
                    repuestos: datos.repuestos,
                    mecanicos: datos.mecanicos
                };

                const actualizado = await diagnosticosService.actualizar(editando.id, cambios);
                setDiagnosticos((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

                toast.current?.show({ severity: 'success', summary: 'Diagnóstico actualizado', detail: `Recepción ${actualizado.codigoRecepcion}`, life: 3000 });
                cerrarDialogo();
                return;
            }

            const creado = await diagnosticosService.crear(datos);
            // La grilla es lazy: se recarga desde el servidor en vez de insertar en memoria.
            await cargar();

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: `Recepción ${creado.codigoRecepcion}`, life: 3000 });
            cerrarDialogo();
            abrirDetalle(creado);
        } catch (error) {
            // Criterio 5 del #56 contra el del #55: **son dos literales**, elegidos según si se edita.
            mostrarError(error, editando ? MENSAJE_ACTUALIZACION_FALLIDA : MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- #56: el cambio de estado y el historial --- */

    /**
     * Criterio 4. Devuelve la fila actualizada, así que el cambio se refleja **sin recargar**; y el
     * historial se relee, porque acaba de tener un evento nuevo.
     */
    const cambiarEstado = async (diagnostico: Diagnostico, nombreDelEstado: string) => {
        const estado = estados.find((item) => item.nombre === nombreDelEstado);

        if (!estado) {
            return;
        }

        setCambiandoEstado(true);

        try {
            const actualizado = await diagnosticosService.cambiarEstado(diagnostico.id, estado.id);
            setDiagnosticos((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
            setDetalleDe((previo) => (previo && previo.id === actualizado.id ? actualizado : previo));

            toast.current?.show({ severity: 'success', summary: MENSAJE_ESTADO_ACTUALIZADO, detail: actualizado.estado ?? '', life: 3000 });

            await cargarHistorial(actualizado.id);
        } catch (error) {
            /*
             * El rechazo de la transición y el «no se puede modificar un diagnóstico aprobado o
             * rechazado» llegan como 409 con su literal, así que se muestran tal cual.
             */
            mostrarError(error, MENSAJE_ESTADO_FALLIDO);
        } finally {
            setCambiandoEstado(false);
        }
    };

    const cargarHistorial = async (id: number) => {
        setCargandoHistorial(true);

        try {
            setHistorial(await diagnosticosService.listarHistorial(id));
        } catch {
            // El historial es información de apoyo: si falla, el detalle sigue siendo útil.
            setHistorial([]);
        } finally {
            setCargandoHistorial(false);
        }
    };

    /**
     * #57, criterios 2 a 5. La confirmación va con el **literal exacto** y todo el trabajo dentro de
     * `accept`: cancelar no dispara nada.
     *
     * La segunda línea del diálogo dice **qué habilita** aprobar —queda listo para cotizar y deja de
     * ser editable—, que es lo que hace que la decisión no sea a ciegas. No es del criterio, pero
     * aprobar es irreversible desde la pantalla y conviene decirlo antes.
     */
    const confirmarAprobacion = (diagnostico: Diagnostico) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_APROBACION}</span>
                    <small className="text-500">{DETALLE_APROBACION}</small>
                </div>
            ),
            header: 'Aprobar diagnóstico',
            icon: 'pi pi-check-circle',
            acceptLabel: 'Aprobar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                setAprobando(true);

                try {
                    const aprobado = await diagnosticosService.aprobar(diagnostico.id);
                    setDiagnosticos((previos) => previos.map((item) => (item.id === aprobado.id ? aprobado : item)));
                    setDetalleDe((previo) => (previo && previo.id === aprobado.id ? aprobado : previo));

                    toast.current?.show({ severity: 'success', summary: MENSAJE_APROBADO, detail: `Recepción ${aprobado.codigoRecepcion}`, life: 3000 });

                    await cargarHistorial(aprobado.id);
                } catch (error) {
                    /*
                     * Criterio 5: **el estado original se mantiene**. No hay nada que revertir en la
                     * pantalla porque el estado local sólo se toca con la respuesta correcta — el
                     * `catch` no lo modifica.
                     *
                     * El rechazo del criterio 3 llega como 409 con su literal y se muestra tal cual.
                     */
                    mostrarError(error, MENSAJE_APROBACION_FALLIDA);
                } finally {
                    setAprobando(false);
                }
            }
        });
    };

    /**
     * #58, criterios 1 a 5. **Un diálogo propio y no un `confirmDialog`**: el criterio 1 pide **el
     * motivo** antes de continuar, y un diálogo de confirmación no tiene dónde escribirlo.
     *
     * Es la misma decisión que el #50 tomó con la cancelación de una cita.
     */
    const registrarRechazo = async () => {
        if (!rechazandoDe) {
            return;
        }

        const motivo = motivoDeRechazo.trim();

        if (motivo.length < 5) {
            setErrorMotivoDeRechazo(`${MENSAJE_MOTIVO_DE_RECHAZO_REQUERIDO} Debe tener al menos 5 caracteres.`);
            return;
        }

        setErrorMotivoDeRechazo(null);
        setRechazando(true);

        try {
            const rechazado = await diagnosticosService.registrarRechazo(rechazandoDe.id, motivo);

            // Criterio 4: se refleja en la lista sin recargar.
            setDiagnosticos((previos) => previos.map((item) => (item.id === rechazado.id ? rechazado : item)));
            setDetalleDe((previo) => (previo && previo.id === rechazado.id ? rechazado : previo));

            toast.current?.show({ severity: 'success', summary: MENSAJE_RECHAZO_REGISTRADO, detail: `Recepción ${rechazado.codigoRecepcion}`, life: 3000 });

            setRechazandoDe(null);
            await cargarHistorial(rechazado.id);
        } catch (error) {
            /*
             * Criterio 5: **el estado original se mantiene**. El estado local sólo se toca con la
             * respuesta correcta, y el diálogo sigue abierto con el motivo escrito.
             */
            mostrarError(error, MENSAJE_RECHAZO_FALLIDO);
        } finally {
            setRechazando(false);
        }
    };

    const abrirRechazo = (diagnostico: Diagnostico) => {
        setRechazandoDe(diagnostico);
        setMotivoDeRechazo('');
        setErrorMotivoDeRechazo(null);
    };

    /** Abre el detalle y trae su historial. */
    const abrirDetalle = (diagnostico: Diagnostico) => {
        setDetalleDe(diagnostico);
        setHistorial([]);
        cargarHistorial(diagnostico.id);
    };

    /* --- los dos sub-formularios de líneas --- */

    const agregarRepuesto = () => {
        const disponible = catalogoDeRepuestos.find((producto) => !repuestosElegidos.some((renglon) => renglon.productoId === producto.id));

        if (disponible) {
            setRepuestosElegidos([...repuestosElegidos, { productoId: disponible.id, cantidad: 1 }]);
        }
    };

    const cambiarRepuesto = (indice: number, cambios: Partial<RenglonDeRepuesto>) => {
        setRepuestosElegidos(repuestosElegidos.map((renglon, i) => (i === indice ? { ...renglon, ...cambios } : renglon)));
    };

    const quitarRepuesto = (indice: number) => {
        setRepuestosElegidos(repuestosElegidos.filter((_, i) => i !== indice));
    };

    /* --- render --- */

    const alPaginar = (evento: DataTablePageEvent) => {
        setPrimeraFila(evento.first);
        setTamanioPagina(evento.rows);
    };

    const alOrdenar = (evento: DataTableSortEvent) => {
        setCampoOrden(evento.sortField || undefined);
        setDireccionOrden(evento.sortOrder === -1 ? -1 : 1);
        setPrimeraFila(0);
    };

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_DIAGNOSTICOS;

    /**
     * Criterio 2 del #59: los tres filtros. Van **al servidor**; el buscador de texto queda en el
     * cliente para conservar el «sin acentos» gratis de PrimeReact (#42).
     */
    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <div className="flex align-items-center gap-2">
                    <h5 className="m-0">Diagnósticos</h5>
                    {soloLectura && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
                </div>
                {!soloLectura && <Button label="Nuevo diagnóstico" icon="pi pi-plus" onClick={abrirNuevo} />}
            </div>

            <div className="flex flex-wrap gap-2 align-items-center">
                <SelectButton
                    value={rango}
                    options={RANGOS_DE_DIAGNOSTICOS.map((item) => ({ label: item.etiqueta, value: item.clave }))}
                    onChange={(e) => e.value && setRango(e.value as ClaveDeRangoDeDiagnosticos)}
                    allowEmpty={false}
                />

                {/* `showClear` es la única forma de volver a «todos» sin recargar la página. */}
                <Dropdown
                    value={estadoFiltrado}
                    options={estados}
                    optionLabel="nombre"
                    optionValue="id"
                    showClear
                    placeholder="Todos los estados"
                    onChange={(e) => setEstadoFiltrado((e.value as number) ?? null)}
                    className="w-full sm:w-14rem"
                />

                <Dropdown
                    value={empleadoFiltrado}
                    options={mecanicos}
                    optionLabel="nombre"
                    optionValue="id"
                    filter
                    showClear
                    placeholder="Todos los mecánicos"
                    onChange={(e) => setEmpleadoFiltrado((e.value as number) ?? null)}
                    className="w-full sm:w-14rem"
                />

                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>

                <span className="text-500 text-sm ml-auto">
                    {total} {total === 1 ? 'diagnóstico' : 'diagnósticos'}
                </span>
            </div>
        </div>
    );

    const error = (campo: keyof Errores) => errores[campo] && <small className="p-error block mt-1">{errores[campo]}</small>;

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

                    <DataTable
                        value={diagnosticos}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        /*
                         * #292 (RF-078/TRV-03): lazy de verdad — búsqueda, orden y paginación los
                         * resuelve `sp_Diagnosticos_Listar` en la base. Antes de esto, el rango por
                         * omisión «todo» traía **todos** los diagnósticos a memoria (RNF-020).
                         */
                        lazy
                        paginator
                        first={primeraFila}
                        rows={tamanioPagina}
                        totalRecords={total}
                        onPage={alPaginar}
                        onSort={alOrdenar}
                        sortField={campoOrden}
                        sortOrder={direccionOrden}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(e) => abrirDetalle(e.value as Diagnostico)}
                    >
                        <Column field="fechaHora" header="Fecha" sortable style={{ width: '13rem' }} body={(d: Diagnostico) => enFechaHora(d.fechaHora)} />
                        {/*
                          * Criterio 1: «código». **`Diagnosticos` no tiene `CodigoDiagnostico`** — los
                          * consecutivos existen en citas, recepciones, órdenes, cotizaciones y
                          * facturas, no acá. Así que el código visible es el de la **recepción** —de
                          * donde nace el diagnóstico y el número que el cliente ya tiene anotado— con
                          * el id del diagnóstico al lado, para poder referirse a uno concreto cuando
                          * una recepción tiene más de uno.
                          */}
                        <Column
                            field="codigoRecepcion"
                            header="Código"
                            style={{ width: '13rem' }}
                            body={(d: Diagnostico) => codigoDeDiagnostico(d.codigoRecepcion, d.id)}
                        />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column header="Vehículo" body={(d: Diagnostico) => `${d.placa}${d.marca ? ` — ${d.marca} ${d.modelo ?? ''}`.trimEnd() : ''}`} />
                        <Column field="problemasEncontrados" header="Problema encontrado" body={(d: Diagnostico) => <span className="text-overflow-ellipsis">{d.problemasEncontrados ?? '—'}</span>} />
                        <Column field="empleadoResponsableNombre" header="Responsable" style={{ width: '11rem' }} />
                        <Column
                            field="costoEstimado"
                            header="Costo estimado"
                            align="right"
                            style={{ width: '11rem' }}
                            body={(d: Diagnostico) => enColones(d.costoEstimado)}
                        />
                        <Column
                            field="estado"
                            header="Estado"
                            sortable
                            style={{ width: '11rem' }}
                            body={(d: Diagnostico) => <Tag value={d.estado ?? '—'} severity={severidadDeEstado(d.estado)} />}
                        />
                    </DataTable>

                    {/* --- el diálogo de alta: los nueve campos del criterio 1 y las tres listas --- */}
                    <Dialog
                        visible={dialogoVisible}
                        onHide={cerrarDialogo}
                        header={editando ? 'Editar diagnóstico' : 'Nuevo diagnóstico'}
                        footer={
                            <div className="flex justify-content-end gap-2">
                                <Button label="Cancelar" severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
                                <Button label={editando ? 'Actualizar' : 'Registrar'} icon="pi pi-check" onClick={guardar} loading={guardando} />
                            </div>
                        }
                        modal
                        style={{ width: '60rem' }}
                        breakpoints={{ '960px': '95vw' }}
                        draggable={false}
                    >
                        <div className="formgrid grid pt-2">
                            {/*
                              * El diagnóstico cuelga de la **recepción**, no del vehículo directo:
                              * `Diagnosticos.RecepcionID` es su única relación con el cliente y el
                              * auto. Por eso el primer campo es la recepción y no el cliente.
                              */}
                            <div className="field col-12 md:col-7">
                                <label htmlFor="recepcionId">Recepción *</label>
                                <Dropdown
                                    inputId="recepcionId"
                                    value={recepcionId}
                                    options={recepciones}
                                    optionLabel="codigo"
                                    optionValue="id"
                                    filter
                                    placeholder={recepciones.length === 0 ? 'Sin recepciones registradas' : 'Seleccione'}
                                    disabled={Boolean(editando)}
                                    onChange={(e) => setRecepcionId(e.value as number)}
                                    itemTemplate={(recepcion: Recepcion) => (
                                        <span>
                                            {recepcion.codigo}
                                            <span className="text-500">
                                                {' '}
                                                — {recepcion.clienteNombre}, {recepcion.placa}
                                            </span>
                                        </span>
                                    )}
                                    className={classNames('w-full', { 'p-invalid': errores.recepcionId })}
                                />
                                {error('recepcionId')}
                                {editando && <small className="text-500">Un diagnóstico pertenece a la recepción que lo originó.</small>}
                            </div>

                            <div className="field col-12 md:col-5">
                                <label htmlFor="empleadoResponsableId">Mecánico responsable *</label>
                                <Dropdown
                                    inputId="empleadoResponsableId"
                                    value={empleadoResponsableId}
                                    options={mecanicos}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder={mecanicos.length === 0 ? 'Sin mecánicos disponibles' : 'Seleccione'}
                                    onChange={(e) => setEmpleadoResponsableId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.empleadoResponsableId })}
                                />
                                {error('empleadoResponsableId')}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="problemasEncontrados">Problemas encontrados *</label>
                                <InputTextarea
                                    id="problemasEncontrados"
                                    value={problemasEncontrados}
                                    maxLength={1000}
                                    rows={2}
                                    onChange={(e) => setProblemasEncontrados(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errores.problemasEncontrados })}
                                    autoResize
                                />
                                {error('problemasEncontrados')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="pruebasRealizadas">Pruebas realizadas</label>
                                <InputTextarea id="pruebasRealizadas" value={pruebasRealizadas} maxLength={1000} rows={2} onChange={(e) => setPruebasRealizadas(e.target.value)} className="w-full" autoResize />
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="posiblesCausas">Posibles causas</label>
                                <InputTextarea id="posiblesCausas" value={posiblesCausas} maxLength={1000} rows={2} onChange={(e) => setPosiblesCausas(e.target.value)} className="w-full" autoResize />
                            </div>

                            <div className="field col-12">
                                <label htmlFor="recomendaciones">Recomendaciones</label>
                                <InputTextarea id="recomendaciones" value={recomendaciones} maxLength={1000} rows={2} onChange={(e) => setRecomendaciones(e.target.value)} className="w-full" autoResize />
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="manoObraEstimadaHoras">Mano de obra (horas)</label>
                                <InputNumber
                                    inputId="manoObraEstimadaHoras"
                                    value={manoObraEstimadaHoras}
                                    onValueChange={(e) => setManoObraEstimadaHoras(e.value ?? null)}
                                    min={0}
                                    maxFractionDigits={2}
                                    className="w-full"
                                />
                            </div>

                            {/* Texto en la tabla: '1 día', '2 a 3 horas'. No un número de minutos. */}
                            <div className="field col-12 md:col-4">
                                <label htmlFor="tiempoEstimadoReparacion">Tiempo estimado</label>
                                <InputText
                                    id="tiempoEstimadoReparacion"
                                    value={tiempoEstimadoReparacion}
                                    maxLength={50}
                                    placeholder="1 día"
                                    onChange={(e) => setTiempoEstimadoReparacion(e.target.value)}
                                    className="w-full"
                                />
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="costoEstimado">Costo estimado</label>
                                <InputNumber
                                    inputId="costoEstimado"
                                    value={costoEstimado ?? (sugerido > 0 ? sugerido : null)}
                                    onValueChange={(e) => setCostoEstimado(e.value ?? null)}
                                    mode="currency"
                                    currency="CRC"
                                    locale="es-CR"
                                    min={0}
                                    className="w-full"
                                />
                                {sugerido > 0 && <small className="text-500 block mt-1">Sugerido: {enColones(sugerido)}. {AVISO_PRECIOS_CORTO}</small>}
                            </div>

                            <Divider />

                            {/*
                              * Criterio 2: los servicios. **Un `MultiSelect` y no una tabla con
                              * cantidad**, porque `ServiciosXDiagnosticos` no tiene columna de
                              * cantidad: pedirla en la pantalla sería pedir un dato que no se puede
                              * guardar. Ver el aviso de abajo.
                              */}
                            <div className="field col-12">
                                <label htmlFor="servicios">Servicios requeridos</label>
                                <MultiSelect
                                    inputId="servicios"
                                    value={serviciosElegidos}
                                    options={catalogoDeServicios}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    display="chip"
                                    placeholder="Seleccione los servicios"
                                    onChange={(e) => setServiciosElegidos((e.value as number[]) ?? [])}
                                    itemTemplate={(servicio: (typeof catalogoDeServicios)[number]) => (
                                        <span>
                                            {servicio.nombre}
                                            <span className="text-500"> — {enColones(servicio.precioBase)}</span>
                                        </span>
                                    )}
                                    className="w-full"
                                />
                                {serviciosElegidos.length === 0 && <small className="text-500">{SIN_SERVICIOS}</small>}
                            </div>

                            {/*
                              * Criterio 3: los repuestos, **con cantidad** —esa sí existe— y con la
                              * **existencia disponible** a la vista.
                              */}
                            <div className="field col-12">
                                <div className="flex align-items-center justify-content-between mb-2">
                                    <label className="m-0">Repuestos necesarios</label>
                                    <Button label="Agregar" icon="pi pi-plus" size="small" text onClick={agregarRepuesto} disabled={repuestosElegidos.length >= catalogoDeRepuestos.length} />
                                </div>

                                {repuestosElegidos.length === 0 && <small className="text-500">{SIN_REPUESTOS}</small>}

                                <div className="flex flex-column gap-2">
                                    {repuestosElegidos.map((renglon, indice) => {
                                        const producto = catalogoDeRepuestos.find((item) => item.id === renglon.productoId);
                                        const insuficiente = producto ? renglon.cantidad > producto.existenciaDisponible : false;

                                        return (
                                            <div key={indice} className="flex flex-column gap-1">
                                                <div className="flex gap-2 align-items-center">
                                                    <Dropdown
                                                        value={renglon.productoId}
                                                        options={catalogoDeRepuestos}
                                                        optionLabel="nombre"
                                                        optionValue="id"
                                                        filter
                                                        onChange={(e) => cambiarRepuesto(indice, { productoId: e.value as number })}
                                                        itemTemplate={(item: (typeof catalogoDeRepuestos)[number]) => (
                                                            <span>
                                                                {item.nombre}
                                                                <span className="text-500">
                                                                    {' '}
                                                                    — {enColones(item.precioVenta)}, {item.existenciaDisponible} disp.
                                                                </span>
                                                            </span>
                                                        )}
                                                        className="flex-1"
                                                    />
                                                    <InputNumber
                                                        value={renglon.cantidad}
                                                        onValueChange={(e) => cambiarRepuesto(indice, { cantidad: e.value ?? 0 })}
                                                        min={0.01}
                                                        maxFractionDigits={2}
                                                        showButtons
                                                        className={classNames('w-9rem', { 'p-invalid': insuficiente })}
                                                    />
                                                    {/* Criterio 3: la existencia disponible, siempre visible. */}
                                                    <span className={insuficiente ? 'text-orange-500 w-8rem text-sm' : 'text-500 w-8rem text-sm'}>{producto?.existenciaDisponible ?? 0} disponibles</span>
                                                    <Button icon="pi pi-times" rounded text severity="danger" onClick={() => quitarRepuesto(indice)} />
                                                </div>
                                                {/*
                                                  * Es un **aviso, no un bloqueo**: un diagnóstico puede
                                                  * pedir un repuesto que hay que encargar. Bloquearlo
                                                  * impediría diagnosticar lo que realmente hace falta.
                                                  */}
                                                {insuficiente && <small className="text-orange-500">{AVISO_EXISTENCIA_INSUFICIENTE}</small>}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Criterio 4: varios mecánicos. El responsable se agrega solo. */}
                            <div className="field col-12">
                                <label htmlFor="mecanicos">Otros mecánicos asignados</label>
                                <MultiSelect
                                    inputId="mecanicos"
                                    value={mecanicosElegidos}
                                    options={mecanicos.filter((mecanico) => mecanico.id !== empleadoResponsableId)}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    display="chip"
                                    placeholder="Opcional"
                                    onChange={(e) => setMecanicosElegidos((e.value as number[]) ?? [])}
                                    className="w-full"
                                />
                                <small className="text-500">El mecánico responsable queda asignado automáticamente.</small>
                            </div>

                            {/*
                              * **El aviso que hace honesta a esta pantalla.** Los criterios 2 y 3 piden
                              * precios que el esquema no guarda, así que estos son los vigentes del
                              * catálogo y pueden cambiar. Sin decirlo, alguien lee el total como un
                              * compromiso de precio.
                              */}
                            <div className="field col-12">
                                <Message severity="info" className="w-full" text={AVISO_PRECIOS_VIGENTES} />
                            </div>

                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <Tag value={editando?.estado ?? ESTADO_INICIAL} severity={severidadDeEstado(editando?.estado ?? ESTADO_INICIAL)} />
                                    <small className="text-500">
                                        {editando ? 'Se cambia desde el detalle.' : 'Todo diagnóstico nuevo se registra en este estado.'}
                                    </small>
                                </div>
                            </div>
                        </div>
                    </Dialog>

                    {/* --- el detalle --- */}
                    <Dialog
                        visible={detalleDe !== null}
                        onHide={() => setDetalleDe(null)}
                        header={detalleDe ? `Diagnóstico de ${detalleDe.codigoRecepcion}` : 'Detalle'}
                        modal
                        style={{ width: '46rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                    >
                        {detalleDe && (
                            <div className="flex flex-column gap-3 pt-2">
                                <div className="flex align-items-center gap-2 flex-wrap">
                                    <Tag value={detalleDe.estado ?? '—'} severity={severidadDeEstado(detalleDe.estado)} />
                                    <span className="text-500">{enFechaHora(detalleDe.fechaHora)}</span>
                                </div>

                                <div className="grid">
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Cliente</span>
                                        <span>{detalleDe.clienteNombre}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Vehículo</span>
                                        <span>
                                            {detalleDe.placa}
                                            {detalleDe.marca && <span className="text-500"> — {detalleDe.marca} {detalleDe.modelo}</span>}
                                        </span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Responsable</span>
                                        <span>{detalleDe.empleadoResponsableNombre ?? '—'}</span>
                                    </div>
                                    <div className="col-12 md:col-6">
                                        <span className="text-500 text-sm block">Mano de obra / tiempo</span>
                                        <span>
                                            {detalleDe.manoObraEstimadaHoras ?? '—'} h
                                            {detalleDe.tiempoEstimadoReparacion && <span className="text-500"> — {detalleDe.tiempoEstimadoReparacion}</span>}
                                        </span>
                                    </div>
                                </div>

                                {[
                                    ['Problemas encontrados', detalleDe.problemasEncontrados],
                                    ['Pruebas realizadas', detalleDe.pruebasRealizadas],
                                    ['Posibles causas', detalleDe.posiblesCausas],
                                    ['Recomendaciones', detalleDe.recomendaciones]
                                ].map(([titulo, valor]) =>
                                    valor ? (
                                        <div key={titulo as string}>
                                            <span className="text-500 text-sm block">{titulo}</span>
                                            <span>{valor}</span>
                                        </div>
                                    ) : null
                                )}

                                <Divider className="my-1" />

                                <div>
                                    <span className="text-500 text-sm block mb-1">Servicios requeridos</span>
                                    {detalleDe.servicios.length === 0 ? (
                                        <small className="text-500">{SIN_SERVICIOS}</small>
                                    ) : (
                                        <DataTable value={detalleDe.servicios} dataKey="id" responsiveLayout="scroll">
                                            <Column field="codigoInterno" header="Código" style={{ width: '9rem' }} />
                                            <Column field="nombre" header="Servicio" />
                                            <Column field="precioVigente" header="Precio vigente" align="right" style={{ width: '11rem' }} body={(s: { precioVigente: number }) => enColones(s.precioVigente)} />
                                        </DataTable>
                                    )}
                                </div>

                                <div>
                                    <span className="text-500 text-sm block mb-1">Repuestos necesarios</span>
                                    {detalleDe.repuestos.length === 0 ? (
                                        <small className="text-500">{SIN_REPUESTOS}</small>
                                    ) : (
                                        <DataTable value={detalleDe.repuestos} dataKey="id" responsiveLayout="scroll">
                                            <Column field="codigoInterno" header="Código" style={{ width: '9rem' }} />
                                            <Column field="nombre" header="Repuesto" />
                                            <Column field="cantidad" header="Cantidad" align="right" style={{ width: '7rem' }} />
                                            <Column field="precioVigente" header="Precio vigente" align="right" style={{ width: '10rem' }} body={(r: { precioVigente: number }) => enColones(r.precioVigente)} />
                                            <Column
                                                field="existenciaDisponible"
                                                header="Disponible"
                                                align="right"
                                                style={{ width: '8rem' }}
                                                body={(r: { cantidad: number; existenciaDisponible: number }) => (
                                                    <span className={r.cantidad > r.existenciaDisponible ? 'text-orange-500' : ''}>{r.existenciaDisponible}</span>
                                                )}
                                            />
                                        </DataTable>
                                    )}
                                </div>

                                <div>
                                    <span className="text-500 text-sm block mb-1">Mecánicos asignados</span>
                                    <div className="flex flex-wrap gap-2">
                                        {detalleDe.mecanicos.map((mecanico) => (
                                            <Tag
                                                key={mecanico.id}
                                                value={mecanico.id === detalleDe.empleadoResponsableId ? `${mecanico.nombre} (responsable)` : mecanico.nombre}
                                                severity={mecanico.id === detalleDe.empleadoResponsableId ? 'info' : undefined}
                                            />
                                        ))}
                                    </div>
                                </div>

                                <div className="flex align-items-center justify-content-between p-3 border-round surface-100">
                                    <span className="font-medium">Costo estimado</span>
                                    <span className="text-xl font-bold">{enColones(detalleDe.costoEstimado)}</span>
                                </div>

                                <Message severity="info" className="w-full" text={AVISO_PRECIOS_VIGENTES} />

                                <Divider className="my-1" />

                                {/* --- #56: las acciones y el historial --- */}
                                <div>
                                    <span className="text-500 text-sm block mb-2">Acciones</span>

                                    {!puedeModificar && <small className="text-500">No tiene permiso para modificar diagnósticos.</small>}

                                    <div className="flex flex-wrap gap-2">
                                        {/*
                                          * #57, criterio 1: el botón sólo con `diagnosticos/aprobar`, y
                                          * sólo desde `'Finalizado'` (criterio 3). La API rechaza con
                                          * 403 y con 409 respectivamente — esto sólo evita ofrecer lo
                                          * que va a fallar.
                                          */}
                                        {puedeAprobar && esAprobable(detalleDe.estado) && (
                                            <Button
                                                label="Aprobar"
                                                icon="pi pi-check"
                                                size="small"
                                                severity="success"
                                                loading={aprobando}
                                                onClick={() => confirmarAprobacion(detalleDe)}
                                            />
                                        )}

                                        {/*
                                          * #58. Desde `'Finalizado'` **y `'Aprobado'`**: el cliente
                                          * puede cambiar de opinión después de aprobar. La API lo
                                          * valida igual con 409.
                                          */}
                                        {puedeRechazar && esRechazable(detalleDe.estado) && (
                                            <Button
                                                label="Registrar rechazo"
                                                icon="pi pi-times"
                                                size="small"
                                                severity="danger"
                                                outlined
                                                onClick={() => {
                                                    const diagnostico = detalleDe;
                                                    setDetalleDe(null);
                                                    abrirRechazo(diagnostico);
                                                }}
                                            />
                                        )}
                                    </div>

                                    {puedeModificar && (
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            {/*
                                              * Criterio 1: editar sólo en `'Pendiente'` o `'En
                                              * revisión'`. La regla la impone el servidor —409 con el
                                              * literal del criterio 2— y esto sólo evita ofrecer una
                                              * acción que va a fallar.
                                              */}
                                            {esEditable(detalleDe.estado) && (
                                                <Button
                                                    label="Editar"
                                                    icon="pi pi-pencil"
                                                    size="small"
                                                    outlined
                                                    onClick={() => {
                                                        const diagnostico = detalleDe;
                                                        setDetalleDe(null);
                                                        abrirEdicion(diagnostico);
                                                    }}
                                                />
                                            )}

                                            {/*
                                              * Criterio 3: sólo los tres estados de este tiquete.
                                              * `'Aprobado'` y `'Rechazado por el cliente'` no están —
                                              * la aprobación es el #57 y el rechazo el #58, cada uno
                                              * con su proceso y su permiso.
                                              */}
                                            {transicionesDe(detalleDe.estado).map((nombre) => (
                                                <Button
                                                    key={nombre}
                                                    label={nombre}
                                                    size="small"
                                                    text
                                                    severity="secondary"
                                                    loading={cambiandoEstado}
                                                    onClick={() => cambiarEstado(detalleDe, nombre)}
                                                />
                                            ))}

                                            {transicionesDe(detalleDe.estado).length === 0 && !esEditable(detalleDe.estado) && (
                                                <small className="text-500">Este diagnóstico ya está resuelto y no admite más cambios.</small>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/*
                                  * Criterio 4: el «quién y cuándo». **Sale de `Bitacoras`**, porque
                                  * `Diagnosticos` no tiene esas columnas —`Cotizaciones` sí las tiene,
                                  * así que el esquema lo previó para una y no para la otra—. Si el
                                  * histórico no se mostrara acá, el criterio se cumpliría «en algún
                                  * lugar del sistema» y no donde el usuario mira.
                                  */}
                                <div>
                                    <span className="text-500 text-sm block mb-2">Historial de cambios</span>

                                    {cargandoHistorial && <small className="text-500">Cargando el historial...</small>}

                                    {!cargandoHistorial && historial.length === 0 && <small className="text-500">{SIN_HISTORIAL}</small>}

                                    {!cargandoHistorial && historial.length > 0 && (
                                        <Timeline
                                            value={historial}
                                            /*
                                             * `Timeline` reserva la mitad del ancho para el contenido
                                             * «opuesto» aunque no se use, así que el historial salía
                                             * empujado a la derecha con media columna en blanco. La
                                             * clase anula ese hueco (ver `styles/layout/_content.scss`);
                                             * `opposite` vacío no alcanza, el hueco lo hace el `flex`.
                                             */
                                            align="left"
                                            className="historial-de-estados"
                                            content={(evento: EventoDeDiagnostico) => (
                                                <div className="mb-3">
                                                    <span className="block font-medium">{evento.accion}</span>
                                                    <small className="text-500 block">
                                                        {evento.usuarioNombre ?? '—'} · {enFechaHora(evento.fecha)}
                                                    </small>
                                                    {evento.descripcion && <small className="block">{evento.descripcion}</small>}
                                                </div>
                                            )}
                                        />
                                    )}
                                </div>
                            </div>
                        )}
                    </Dialog>

                    {/*
                      * #58. Un diálogo propio y no un `confirmDialog`: el criterio 1 pide **el
                      * motivo** antes de continuar, y una confirmación no tiene dónde escribirlo. Es
                      * la misma decisión que el #50 tomó con la cancelación de una cita.
                      */}
                    <Dialog
                        visible={rechazandoDe !== null}
                        onHide={() => setRechazandoDe(null)}
                        header="Registrar el rechazo del cliente"
                        footer={
                            <div className="flex justify-content-end gap-2">
                                <Button label="Cancelar" severity="secondary" outlined onClick={() => setRechazandoDe(null)} disabled={rechazando} />
                                <Button label="Registrar rechazo" icon="pi pi-times" severity="danger" onClick={registrarRechazo} loading={rechazando} />
                            </div>
                        }
                        modal
                        style={{ width: '34rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                    >
                        {rechazandoDe && (
                            <div className="flex flex-column gap-3 pt-2">
                                <div className="flex align-items-center gap-2 flex-wrap">
                                    <span className="font-medium">{rechazandoDe.codigoRecepcion}</span>
                                    <Tag value={rechazandoDe.estado ?? '—'} severity={severidadDeEstado(rechazandoDe.estado)} />
                                    <i className="pi pi-arrow-right text-500" />
                                    <Tag value="Rechazado por el cliente" severity="danger" />
                                </div>

                                <div>
                                    <label htmlFor="motivoDeRechazo" className="block mb-2">
                                        Motivo indicado por el cliente *
                                    </label>
                                    <InputTextarea
                                        id="motivoDeRechazo"
                                        value={motivoDeRechazo}
                                        maxLength={500}
                                        rows={3}
                                        onChange={(e) => setMotivoDeRechazo(e.target.value)}
                                        className={classNames('w-full', { 'p-invalid': errorMotivoDeRechazo })}
                                        autoResize
                                        autoFocus
                                    />
                                    {errorMotivoDeRechazo && <small className="p-error block mt-1">{errorMotivoDeRechazo}</small>}
                                    <small className="text-500 block mt-1">Queda en la bitácora con el usuario y la fecha. Es la única explicación de por qué el trabajo no se hizo.</small>
                                </div>

                                {/*
                                  * Lo que el rechazo bloquea. Criterio 3: la regla la aplica el #60
                                  * cuando alguien intenta cotizar, y decirlo acá es lo que hace que la
                                  * decisión no sea a ciegas.
                                  */}
                                <Message severity="warn" className="w-full" text="Un diagnóstico rechazado no se puede cotizar ni volver a modificar." />
                            </div>
                        )}
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default DiagnosticosPage;
