'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTablePageEvent, DataTableSortEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Divider } from 'primereact/divider';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { MultiSelect } from 'primereact/multiselect';
import { Tag } from 'primereact/tag';
import { Timeline } from 'primereact/timeline';
import { Toast } from 'primereact/toast';
import {
    CatalogoDeLineasDeOrden,
    Cotizaciones,
    OpcionDeProductoDeOrden,
    OpcionDeServicioDeOrden,
    OrdenDeTrabajo,
    RepuestoDeOrden,
    ServicioDeOrden,
    MecanicoAsignable,
    MecanicoDeOrden,
    CambioDeEstadoDeOrden,
    EstadoDeOrden,
    Bodega,
    Cliente,
    Empleado,
    ContextoDeEntrega,
    EntregaDeVehiculo,
    PendienteDeOrden
} from '@/types';

import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_BAJO_MINIMO,
    AVISO_COSTO_HORA_MANUAL,
    AVISO_COTIZACION_OBLIGATORIA,
    AVISO_ESTADOS_CON_ACCION_PROPIA,
    AVISO_NO_DESCUENTA_INVENTARIO,
    AVISO_SIN_DESCUENTO_POR_LINEA,
    AVISO_SIN_EMPLEADO_VINCULADO,
    AVISO_UNA_ACTIVIDAD_POR_MECANICO,
    avisoDeHorasAcumuladas,
    CONFIRMAR_APROBACION,
    CONFIRMAR_CAMBIO_DE_ESTADO,
    CONFIRMAR_CONSUMO,
    CONFIRMAR_QUITAR_LINEA,
    CONFIRMAR_RETIRO,
    CONFIRMAR_RETIRO_CON_ACTIVIDAD,
    costoDeManoObra,
    destinosDesde,
    DETALLE_APROBACION,
    DETALLE_AUTORIZACION_INVENTARIO,
    DETALLE_AUTORIZACION_REQUERIDA,
    DETALLE_CONSUMO,
    DETALLE_RETIRO_CON_ACTIVIDAD,
    esAsignacionVigente,
    ESTADO_ACTIVIDAD_RETIRADO,
    ESTADOS_DE_ACTIVIDAD,
    ESTADOS_DE_ORDEN,
    ETIQUETA_ATRASADA,
    ETIQUETA_BODEGA_DE_SALIDA,
    AVISO_BODEGA_DE_SALIDA,
    ETIQUETA_CONSUMIDO,
    ETIQUETA_MIS_ORDENES,
    LARGO_OBSERVACION_ESTADO,
    LEYENDA_ATRASADA,
    lineaDeServicioParaOrden,
    MENSAJE_ACTIVIDAD_FALLIDA,
    MENSAJE_ACTIVIDAD_REGISTRADA,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_CAMBIO_ESTADO_FALLIDO,
    MENSAJE_CARGA_ORDENES_FALLIDA,
    MENSAJE_ESTADO_CAMBIADO,
    MENSAJE_HISTORIAL_FALLIDO,
    MENSAJE_OBSERVACION_REQUERIDA,
    SIN_CAMBIOS_DE_ESTADO,
    SIN_MECANICOS_ASIGNADOS,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_APROBACION_FALLIDA,
    MENSAJE_APROBADA,
    MENSAJE_ASIGNACION_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_CONSUMO_FALLIDO,
    MENSAJE_CONSUMO_REGISTRADO,
    MENSAJE_EXISTENCIA_INSUFICIENTE,
    MENSAJE_FECHAS_INVERTIDAS,
    MENSAJE_FECHA_FIN_REQUERIDA,
    MENSAJE_HORAS_INVALIDAS,
    MENSAJE_MECANICO_RETIRADO,
    MENSAJE_MECANICOS_ASIGNADOS,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_ORDEN_ACTUALIZADA,
    MENSAJE_ORDEN_NO_ASIGNABLE,
    MENSAJE_ORDEN_NO_EDITABLE,
    MENSAJE_RETIRO_FALLIDO,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_COTIZACIONES_APROBADAS,
    MENSAJE_SIN_ORDENES,
    MENSAJE_SIN_PENDIENTES_DE_CONSUMO,
    pendientesDeConsumo,
    PRIORIDAD_POR_OMISION,
    PRIORIDADES,
    sePuedeAprobar,
    sePuedeEditarLineas,
    sePuedenCambiarAsignaciones,
    severidadDeEstado,
    severidadDePrioridad,
    SIN_ACTIVIDAD,
    SIN_HISTORIAL,
    SIN_MECANICOS,
    SIN_REPUESTOS,
    SIN_SERVICIOS,
    tieneActividad
} from '../../../data/ordenes';
import { ErrorDeNegocio, ErrorHttp, bodegasService, clientesService, cotizacionesService, empleadosService, entregasService, ordenesService } from '../../../services';
import {
    ACCION_AUTORIZAR,
    AVISO_AUTORIZACION_EN_BITACORA,
    AVISO_CONFIRMACION_SIN_REGISTRO,
    MENSAJE_AUTORIZACION_FALLIDA,
    MENSAJE_ENTREGA_AUTORIZADA,
    MENSAJE_MOTIVO_REQUERIDO,
    MENSAJE_TIENE_PENDIENTES,
    esPendienteDeFactura,
    CONFIRMAR_ENTREGA,
    DETALLE_ENTREGA,
    ETIQUETA_ACEPTACION_CLIENTE,
    ETIQUETA_TRABAJOS_CONFIRMADOS,
    MENSAJE_ENTREGA_FALLIDA,
    MENSAJE_ENTREGA_REGISTRADA,
    MENSAJE_FALTAN_CONFIRMACIONES,
    MENSAJE_KILOMETRAJE_MENOR,
    SIN_ENTREGA,
    avisoDeGarantia,
    ETIQUETA_REGISTRAR_GARANTIA,
    rutaDeGarantiaDeLaOrden
} from '../../../data/entregas';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSesion } from '../../../layout/context/sesioncontext';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/*
 * Sólo la fecha, sin desplazarla por la zona horaria del navegador (mismo arreglo de
 * `garantias/page.tsx`, `deDia`): `new Date(iso)` interpreta un ISO sin hora local como medianoche
 * UTC, y `toLocaleDateString` la vuelve a convertir a la zona del navegador — en cualquier zona
 * detrás de UTC (Costa Rica, UTC-6) eso muestra el día anterior.
 */
const enFecha = (iso: string | null): string => {
    if (!iso) return '—';
    const [anio, mes, dia] = iso.slice(0, 10).split('-').map(Number);
    return new Date(anio, mes - 1, dia).toLocaleDateString('es-CR');
};
const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/** Las líneas aprobadas de una cotización, ya mapeadas a la forma que la orden guarda. */
const lineasAprobadasDe = (cotizacion: Cotizaciones) => ({
    servicios: cotizacion.servicios
        .filter((linea) => linea.aprobado)
        .map((linea) => ({ servicioId: linea.servicioId, nombre: linea.nombre, ...lineaDeServicioParaOrden(linea.horasManoObra, linea.costoManoObra) })),
    repuestos: cotizacion.repuestos
        .filter((linea) => linea.aprobado)
        .map((linea) => ({ productoId: linea.productoId, nombre: linea.nombre, cantidad: linea.cantidad ?? 0, precioUnitario: linea.precioUnitario ?? 0 }))
});

/**
 * Órdenes de trabajo (#65).
 *
 * **El formulario parte de una cotización aprobada**, y no porque el requerimiento lo pida —el
 * criterio 1 describe una «Nueva orden» desde cero— sino porque `OrdenesTrabajo.CotizacionID` es
 * `NOT NULL` y hoy no hay otra forma. El aviso de la pantalla lo dice; ver `docs/DUDAS-41-65.md`.
 *
 * El día que la columna admita nulos, esta pantalla necesita quitar una validación y el selector deja
 * de ser obligatorio. Nada más.
 */
/** El SP entiende `campo` y `campo_desc`; la grilla manda 1 o -1. */
const CAMPOS_ORDENABLES: Record<string, string> = { fechaApertura: 'fecha', clienteNombre: 'cliente', estado: 'estado' };

const ordenParaLaApi = (campo: string | undefined, direccion: number | undefined | null): string | undefined => {
    const base = campo ? CAMPOS_ORDENABLES[campo] : undefined;

    if (!base) {
        return undefined;
    }

    return direccion === -1 ? `${base}_desc` : base;
};

const OrdenesPage = () => {
    const [ordenes, setOrdenes] = useState<OrdenDeTrabajo[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');

    /*
     * #292 (RF-078/TRV-03): la grilla es lazy — búsqueda, orden y paginación los resuelve
     * `sp_OrdenesTrabajo_Listar` en la base, no un `paginator` en memoria sobre la lista completa.
     */
    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(10);
    const [campoOrden, setCampoOrden] = useState<string | undefined>('fechaApertura');
    const [direccionOrden, setDireccionOrden] = useState<1 | -1>(-1);
    const [busqueda, setBusqueda] = useState('');
    const [estadoFiltrado, setEstadoFiltrado] = useState<number | null>(null);
    const [prioridadFiltrada, setPrioridadFiltrada] = useState<string | null>(null);

    /* #72: los tres filtros que faltaban. Los días son del **taller**; la API traduce el borde a UTC. */
    const [clienteFiltrado, setClienteFiltrado] = useState<number | null>(null);
    const [mecanicoFiltrado, setMecanicoFiltrado] = useState<number | null>(null);
    const [rango, setRango] = useState<(Date | null)[] | null>(null);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [mecanicos, setMecanicos] = useState<Empleado[]>([]);
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /** Las cotizaciones que se pueden convertir: aprobadas —total o parcialmente— y sin orden. */
    const [aprobadas, setAprobadas] = useState<Cotizaciones[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [cotizacionId, setCotizacionId] = useState<number | null>(null);
    const [fechaEstimadaEntrega, setFechaEstimadaEntrega] = useState<Date | null>(null);
    const [prioridad, setPrioridad] = useState<string>(PRIORIDAD_POR_OMISION);
    const [observaciones, setObservaciones] = useState('');
    const [errores, setErrores] = useState<{ cotizacionId?: string; fechaEstimadaEntrega?: string }>({});
    const [guardando, setGuardando] = useState(false);

    const [detalleDe, setDetalleDe] = useState<OrdenDeTrabajo | null>(null);
    const [aprobando, setAprobando] = useState(false);

    /* #67: el desplegable de mecánicos y la selección pendiente de guardar. */
    const [asignables, setAsignables] = useState<MecanicoAsignable[]>([]);
    const [seleccionados, setSeleccionados] = useState<number[]>([]);
    const [asignando, setAsignando] = useState(false);

    /* #68: los dos desplegables del detalle y la línea que se está por agregar. */
    const [catalogo, setCatalogo] = useState<CatalogoDeLineasDeOrden>({ servicios: [], productos: [] });
    const [servicioElegido, setServicioElegido] = useState<number | null>(null);
    const [cantidadServicio, setCantidadServicio] = useState<number | null>(1);
    const [productoElegido, setProductoElegido] = useState<number | null>(null);
    const [cantidadRepuesto, setCantidadRepuesto] = useState<number | null>(1);
    const [guardandoLinea, setGuardandoLinea] = useState(false);

    /* #69: la actividad que se está registrando, y de qué asignación. */
    const [actividadDe, setActividadDe] = useState<MecanicoDeOrden | null>(null);
    const [actividadRealizada, setActividadRealizada] = useState('');
    const [fechaInicio, setFechaInicio] = useState<Date | null>(null);
    const [fechaFin, setFechaFin] = useState<Date | null>(null);
    const [horasTrabajadas, setHorasTrabajadas] = useState<number | null>(null);
    const [costoHora, setCostoHora] = useState<number | null>(null);
    const [estadoActividad, setEstadoActividad] = useState<string | null>(null);
    const [observacionesActividad, setObservacionesActividad] = useState('');
    const [erroresActividad, setErroresActividad] = useState<{ actividadRealizada?: string; horasTrabajadas?: string; fechaFin?: string }>({});
    const [registrandoActividad, setRegistrandoActividad] = useState(false);

    const [consumiendo, setConsumiendo] = useState(false);
    /*
     * #70, decisión de la ronda de dudas: **de qué bodega sale el material.**
     *
     * Sin esto el consumo salía siempre de `Productos.BodegaID`, así que un producto con 0 en su bodega
     * por omisión y 8 en otra dejaba la primera **en negativo** y pedía autorización teniendo material
     * en el taller. Con una sola bodega el desplegable no se muestra: no hay nada que elegir.
     */
    const [bodegas, setBodegas] = useState<Bodega[]>([]);
    const [bodegaDeSalida, setBodegaDeSalida] = useState<number | null>(null);

    /*
     * #71: el catálogo de estados **del servidor**. La constante del front traía ids 1..6 mientras la
     * base los tiene en 1002 en adelante, así que el filtro consultaba un estado inexistente y la
     * grilla salía vacía sin ningún error (§11.5 de la guía).
     */
    const [estados, setEstados] = useState<EstadoDeOrden[]>([]);
    const [historial, setHistorial] = useState<CambioDeEstadoDeOrden[]>([]);
    const [cargandoHistorial, setCargandoHistorial] = useState(false);
    const [cambioVisible, setCambioVisible] = useState(false);
    const [estadoDestino, setEstadoDestino] = useState<number | null>(null);
    const [observacionEstado, setObservacionEstado] = useState('');
    const [erroresEstado, setErroresEstado] = useState<{ estadoDestino?: string; observaciones?: string }>({});
    const [cambiandoEstado, setCambiandoEstado] = useState(false);

    /* #76: la entrega de la orden abierta, y el formulario. */
    const [entrega, setEntrega] = useState<EntregaDeVehiculo | null>(null);
    const [contextoEntrega, setContextoEntrega] = useState<ContextoDeEntrega | null>(null);
    const [entregaVisible, setEntregaVisible] = useState(false);
    const [kilometrajeSalida, setKilometrajeSalida] = useState<number | null>(null);
    const [personaRecibe, setPersonaRecibe] = useState('');
    const [estadoPagoId, setEstadoPagoId] = useState<number | null>(null);
    const [trabajosConfirmados, setTrabajosConfirmados] = useState(false);
    const [aceptacionCliente, setAceptacionCliente] = useState(false);
    const [observacionesEntrega, setObservacionesEntrega] = useState('');
    const [recomendaciones, setRecomendaciones] = useState('');
    const [proximaFechaServicio, setProximaFechaServicio] = useState<Date | null>(null);
    const [erroresEntrega, setErroresEntrega] = useState<{ kilometrajeSalida?: string; personaRecibe?: string; estadoPagoId?: string; confirmaciones?: string; motivo?: string }>({});
    /*
     * #77: los requisitos pendientes de la orden abierta y el motivo de la excepción.
     *
     * Se llaman `pendientesDeEntrega` para no confundirlos con los `pendientes` del #70, que son las
     * líneas de repuesto que faltan consumir. Son dos cosas distintas en la misma pantalla.
     */
    const [pendientesDeEntrega, setPendientesDeEntrega] = useState<PendienteDeOrden[]>([]);
    const [modoAutorizacion, setModoAutorizacion] = useState(false);
    const [motivoAutorizacion, setMotivoAutorizacion] = useState('');
    const [registrandoEntrega, setRegistrandoEntrega] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('ordenes');
    const soloLectura = !permisos.tiene('ordenes/registrar');
    /*
     * #76: la entrega pide `ordenes/cerrar` —cerrar el trabajo y entregar el vehículo son la misma
     * responsabilidad—, no `ordenes/registrar`.
     */
    const puedeEntregar = permisos.tiene('ordenes/cerrar');
    /*
     * #77, criterio 2: **clave propia**. Con `ordenes/cerrar` se registra una entrega normal; autorizar
     * la excepción es otra capacidad, y por eso la acción no se muestra sin esta clave.
     */
    const puedeAutorizarEntrega = permisos.tiene('ordenes/autorizar-entrega');

    /**
     * Criterio 1 del #66. Esconder el botón es **comodidad, no seguridad**: la API pide
     * `ordenes/aprobar` igual y responde 403. Y al revés — ofrecer la acción a quien no la tiene le
     * daría un 403 sin explicación.
     *
     * `ordenes/aprobar` está asignado a Administrador y Supervisor, así que **el Mecánico no ve el
     * botón en su propia orden**, que es lo que el criterio quiere.
     */
    const puedeAprobar = permisos.tiene('ordenes/aprobar');

    /**
     * Criterio 2 del #72: **los filtros van al servidor**, no se aplican sobre la lista traída.
     *
     * Filtrar en el navegador daría números distintos con paginación —la página siguiente ya vendría
     * filtrada por otra cosa— y es lo que las cinco listas anteriores decidieron igual.
     *
     * El día viaja como `yyyy-mm-dd`, **sin hora**: el procedimiento traduce el borde del día del
     * taller a UTC con `AT TIME ZONE`. Mandar un instante local acá lo correría seis horas, que es el
     * defecto que el #64 pagó.
     */
    const cargar = useCallback(async () => {
        setCargando(true);

        const soloFecha = (valor: Date | null | undefined): string | undefined => {
            if (!valor) {
                return undefined;
            }

            const mes = String(valor.getMonth() + 1).padStart(2, '0');
            const dia = String(valor.getDate()).padStart(2, '0');

            return `${valor.getFullYear()}-${mes}-${dia}`;
        };

        try {
            const pagina = await ordenesService.listarPaginado({
                estadoOrdenId: estadoFiltrado ?? undefined,
                prioridad: prioridadFiltrada ?? undefined,
                clienteId: clienteFiltrado ?? undefined,
                empleadoId: mecanicoFiltrado ?? undefined,
                desde: soloFecha(rango?.[0]),
                hasta: soloFecha(rango?.[1]),
                busqueda: busqueda || undefined,
                pagina: Math.floor(primeraFila / tamanioPagina) + 1,
                tamanioPagina,
                orden: ordenParaLaApi(campoOrden, direccionOrden) as never
            });
            setOrdenes(pagina.items);
            setTotal(pagina.total);
            setErrorDeCarga(null);
        } catch (excepcion) {
            /* Criterio 5: el literal del #72 y el botón `Reintentar` del banner. */
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_ORDENES_FALLIDA));
            setOrdenes([]);
            setTotal(0);
        } finally {
            setCargando(false);
        }
    }, [estadoFiltrado, prioridadFiltrada, clienteFiltrado, mecanicoFiltrado, rango, primeraFila, tamanioPagina, campoOrden, direccionOrden, busqueda]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    // La búsqueda espera a que la persona deje de escribir antes de pegarle a la API.
    useEffect(() => {
        const temporizador = setTimeout(() => {
            setBusqueda(filtro.trim());
            setPrimeraFila(0);
        }, 350);

        return () => clearTimeout(temporizador);
    }, [filtro]);

    /**
     * Abre el detalle de la orden que venga en la URL (`/ordenes?orden=12` o `?codigo=ORD-2026-0005`).
     *
     * Es lo que hace verdadero el «redirigir al detalle de la orden creada» del criterio 5 del #63:
     * el detalle es un diálogo dentro de esta lista y no una ruta propia, así que sin esto la
     * conversión dejaba al usuario en la lista teniendo que buscar a mano la orden que acababa de
     * crear. También sirve para «ofrecer abrirla» cuando la cotización ya tenía una (criterio 4).
     *
     * Se hace una sola vez por identificador: si el usuario cierra el diálogo, no vuelve a abrirse.
     */
    const parametros = useSearchParams();
    const ordenPedida = parametros?.get('orden') ?? null;
    const codigoPedido = parametros?.get('codigo') ?? null;
    const [abiertaPorUrl, setAbiertaPorUrl] = useState<string | null>(null);

    useEffect(() => {
        const referencia = ordenPedida ?? codigoPedido;

        if (!referencia || abiertaPorUrl === referencia) {
            return;
        }

        /*
         * #292: la grilla ya no trae todas las órdenes a memoria, así que la orden pedida por la
         * URL puede no estar en la página actual. Se busca en la propia página cargada primero
         * —evita un viaje de más cuando ya llegó— y si no aparece se pide directo: por id con
         * `obtener`, o por código con una búsqueda paginada de una sola fila.
         */
        const enLaPagina = ordenes.find((orden) => (ordenPedida ? String(orden.id) === ordenPedida : orden.codigo === codigoPedido));

        if (enLaPagina) {
            setDetalleDe(enLaPagina);
            setAbiertaPorUrl(referencia);
            return;
        }

        let vigente = true;

        const buscar = async () => {
            try {
                if (ordenPedida) {
                    const encontrada = await ordenesService.obtener(Number(ordenPedida));

                    if (vigente && encontrada) {
                        setDetalleDe(encontrada);
                        setAbiertaPorUrl(referencia);
                    }

                    return;
                }

                if (codigoPedido) {
                    const pagina = await ordenesService.listarPaginado({ busqueda: codigoPedido, tamanioPagina: 1 });
                    const encontrada = pagina.items.find((orden) => orden.codigo === codigoPedido) ?? null;

                    if (vigente && encontrada) {
                        setDetalleDe(encontrada);
                        setAbiertaPorUrl(referencia);
                    }
                }
            } catch {
                // Silencioso: si no se puede resolver la referencia de la URL, la lista sigue usable.
            }
        };

        void buscar();

        return () => {
            vigente = false;
        };
    }, [ordenPedida, codigoPedido, ordenes, abiertaPorUrl]);

    /**
     * Las cotizaciones aprobadas para el selector. Se excluyen las que **ya tienen orden**: convertir
     * dos veces la misma cotización duplicaría el trabajo del taller.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const lista = await cotizacionesService.listar();
                const conOrden = new Set(ordenes.map((orden) => orden.cotizacionId));

                if (vivo) {
                    setAprobadas(lista.filter((item) => (item.estado ?? '').toLowerCase().startsWith('aprobada') && !conOrden.has(item.id)));
                }
            } catch {
                if (vivo) {
                    setAprobadas([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [dialogoVisible, ordenes]);

    /**
     * Los catálogos de los dos filtros nuevos. Una sola vez: son catálogos.
     *
     * Los «mecánicos» son los empleados activos, el mismo criterio con el que el resto del sistema
     * arma sus desplegables de mecánico. Si fallan, el filtro no se ofrece y la lista sigue sirviendo.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            const [listaClientes, listaEmpleados] = await Promise.all([
                clientesService.listar().catch(() => [] as Cliente[]),
                empleadosService.listar().catch(() => [] as Empleado[])
            ]);

            if (vivo) {
                setClientes(listaClientes.filter((cliente) => cliente.activo));
                setMecanicos(listaEmpleados.filter((empleado) => empleado.activo));
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /**
     * Criterio 4 del #72: el atajo del Mecánico.
     *
     * **No es un filtro distinto**: precarga el mismo `empleadoId`, así que en el procedimiento hay un
     * solo camino y el atajo es sólo comodidad. Y si el usuario no tiene empleado vinculado, **no se
     * ofrece**: eso no es un error (§2.d).
     */
    const { usuario } = useSesion();
    const empleadoPropio = usuario?.empleadoId ?? null;
    const misOrdenesActivo = Boolean(empleadoPropio) && mecanicoFiltrado === empleadoPropio;

    const alternarMisOrdenes = () => {
        if (!empleadoPropio) {
            return;
        }

        setMecanicoFiltrado(misOrdenesActivo ? null : empleadoPropio);
    };

    const alPaginar = (evento: DataTablePageEvent) => {
        setPrimeraFila(evento.first);
        setTamanioPagina(evento.rows);
    };

    const alOrdenar = (evento: DataTableSortEvent) => {
        setCampoOrden(evento.sortField || undefined);
        setDireccionOrden(evento.sortOrder === -1 ? -1 : 1);
        setPrimeraFila(0);
    };

        /*
     * Los **tres estados de grilla** distinguidos, como en las cinco listas anteriores: la carga que
     * falló no dice lo mismo que «no hay órdenes», y ninguna de las dos dice lo mismo que «tu filtro no
     * encontró nada».
     */
    const hayFiltroActivo = Boolean(filtro.trim() || estadoFiltrado || prioridadFiltrada || clienteFiltrado || mecanicoFiltrado || rango?.[0]);
    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : hayFiltroActivo ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_ORDENES;

    const elegida = useMemo(() => aprobadas.find((item) => item.id === cotizacionId) ?? null, [aprobadas, cotizacionId]);

    /** Criterio 2: sólo las líneas **autorizadas** de la cotización de origen. */
    const lineas = useMemo(() => (elegida ? lineasAprobadasDe(elegida) : { servicios: [], repuestos: [] }), [elegida]);

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setCotizacionId(null);
        setFechaEstimadaEntrega(null);
        setPrioridad(PRIORIDAD_POR_OMISION);
        setObservaciones('');
        setErrores({});
    };

    const guardar = async () => {
        /*
         * Criterio 3. El vehículo llega **por la cotización**, así que el campo que el usuario puede
         * dejar vacío es la fecha estimada — y la cotización misma, que hoy es obligatoria (§2.a).
         */
        const nuevos: typeof errores = {};

        if (!cotizacionId) {
            nuevos.cotizacionId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!fechaEstimadaEntrega) {
            nuevos.fechaEstimadaEntrega = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        if (Object.keys(nuevos).length > 0 || !elegida || !fechaEstimadaEntrega) {
            return;
        }

        setGuardando(true);

        try {
            const creada = await ordenesService.crear({
                vehiculoId: elegida.vehiculoId,
                cotizacionId: elegida.id,
                fechaEstimadaEntrega: fechaEstimadaEntrega.toISOString(),
                prioridad,
                observaciones: observaciones.trim() || undefined,
                servicios: lineas.servicios.map((linea) => ({ servicioId: linea.servicioId, cantidad: linea.cantidad, precioUnitario: linea.precioUnitario })),
                repuestos: lineas.repuestos.map((linea) => ({ productoId: linea.productoId, cantidad: linea.cantidad, precioUnitario: linea.precioUnitario }))
            });

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creada.codigo, life: 4000 });
            cerrarDialogo();
            await cargar();
        } catch (excepcion) {
            /* Criterio 5: el literal **y el formulario intacto** — no se cierra el diálogo. */
            toast.current?.show({ severity: 'error', summary: MENSAJE_ALTA_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setGuardando(false);
        }
    };

    /**
     * Los dos desplegables del criterio 1 y 2 del #68.
     *
     * Se piden una sola vez, con el detalle abierto: son catálogos, no cambian mientras el usuario
     * mira la orden. **Y salen del servidor** (§11.5 de la guía): los ids que viajan al servidor no
     * pueden venir de una constante del front.
     */
    useEffect(() => {
        void cargar();
    }, [cargar]);


    /**
     * Las cotizaciones aprobadas para el selector. Se excluyen las que **ya tienen orden**: convertir
     * dos veces la misma cotización duplicaría el trabajo del taller.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const lista = await cotizacionesService.listar();
                const conOrden = new Set(ordenes.map((orden) => orden.cotizacionId));

                if (vivo) {
                    setAprobadas(lista.filter((item) => (item.estado ?? '').toLowerCase().startsWith('aprobada') && !conOrden.has(item.id)));
                }
            } catch {
                if (vivo) {
                    setAprobadas([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [dialogoVisible, ordenes]);

    /**
     * Los catálogos de los dos filtros nuevos. Una sola vez: son catálogos.
     *
     * Los «mecánicos» son los empleados activos, el mismo criterio con el que el resto del sistema
     * arma sus desplegables de mecánico. Si fallan, el filtro no se ofrece y la lista sigue sirviendo.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            const [listaClientes, listaEmpleados] = await Promise.all([
                clientesService.listar().catch(() => [] as Cliente[]),
                empleadosService.listar().catch(() => [] as Empleado[])
            ]);

            if (vivo) {
                setClientes(listaClientes.filter((cliente) => cliente.activo));
                setMecanicos(listaEmpleados.filter((empleado) => empleado.activo));
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);


    /**
     * La entrega de la orden abierta (#76).
     *
     * Se piden **las dos cosas** —la entrega registrada y el contexto del formulario— porque la pantalla
     * necesita saber si ya se entregó **y**, si no, contra qué kilometraje va a validar. Sin el
     * contexto, el campo quedaría libre y el usuario descubriría el rechazo después de llenar once
     * campos.
     */
    useEffect(() => {
        if (!detalleDe) {
            setEntrega(null);
            setContextoEntrega(null);
            return;
        }

        let vivo = true;

        const traer = async () => {
            const [registrada, contexto, listaPendientes] = await Promise.all([
                entregasService.obtenerPorOrden(detalleDe.id).catch(() => null),
                puedeEntregar ? entregasService.obtenerContexto(detalleDe.id).catch(() => null) : Promise.resolve(null),
                /* #77: los pendientes son información, así que se piden con `ordenes/consultar`. */
                entregasService.listarPendientes(detalleDe.id).catch(() => [] as PendienteDeOrden[])
            ]);

            if (vivo) {
                setEntrega(registrada);
                setContextoEntrega(contexto);
                setPendientesDeEntrega(listaPendientes);
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [detalleDe, puedeEntregar]);

    /**
     * Las bodegas activas, para el desplegable del consumo (#70).
     *
     * Se piden una sola vez y **sin bloquear nada**: si fallan, el consumo sigue funcionando con la
     * bodega por omisión de cada producto, que es el comportamiento anterior.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const lista = await bodegasService.listar();

                if (vivo) {
                    setBodegas(lista.filter((bodega: Bodega) => bodega.activo));
                }
            } catch {
                if (vivo) {
                    setBodegas([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /** El catálogo de estados, una sola vez: es un catálogo, no cambia mientras la pantalla vive. */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const lista = await ordenesService.listarEstados();

                if (vivo) {
                    setEstados(lista);
                }
            } catch {
                /* Sin catálogo el filtro y el diálogo quedan vacíos, pero la lista sigue sirviendo. */
                if (vivo) {
                    setEstados([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /**
     * El desplegable del criterio 1 del #67. Se pide **con la orden abierta** para que `asignado`
     * venga resuelto por el servidor y la pantalla no ofrezca duplicar una asignación que ya existe.
     *
     * §11.5 de la guía: el filtro de «quién es mecánico» **lo decide el servidor**, no una constante
     * del front. Si esta pantalla armara su propia lista, mostraría gente distinta a la agenda de
     * citas y nadie entendería por qué.
     */
    useEffect(() => {
        if (!detalleDe || soloLectura) {
            setAsignables([]);
            return;
        }

        let vivo = true;

        const traer = async () => {
            try {
                const lista = await ordenesService.listarMecanicosAsignables(detalleDe.id);

                if (vivo) {
                    setAsignables(lista);
                }
            } catch {
                /* El desplegable es de apoyo: si falla, el detalle sigue sirviendo para leer. */
                if (vivo) {
                    setAsignables([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [detalleDe, soloLectura]);

    /** Criterio 4 del #71: el historial se pide al abrir el detalle. */
    useEffect(() => {
        if (!detalleDe) {
            setHistorial([]);
            return;
        }

        let vivo = true;

        const traer = async () => {
            try {
                const lista = await ordenesService.listarMecanicosAsignables(detalleDe.id);

                if (vivo) {
                    setAsignables(lista);
                }
            } catch {
                /* El desplegable es de apoyo: si falla, el detalle sigue sirviendo para leer. */
                if (vivo) {
                    setAsignables([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [detalleDe, soloLectura]);

    /** #70: lo que el botón va a descontar. Vacío = ya se consumió todo (o no hay repuestos). */
    const pendientes = useMemo(() => pendientesDeConsumo(detalleDe?.repuestos ?? []), [detalleDe]);

    /** #68: en los cuatro estados terminales las líneas se ven pero no se tocan. */
    const puedeEditarLineas = Boolean(detalleDe) && !soloLectura && sePuedeEditarLineas(detalleDe?.estado ?? null);

    /** La respuesta trae la orden con su total recalculado: reemplazarla cumple el criterio 5 sin recargar. */
    const reemplazarOrden = (orden: OrdenDeTrabajo) => {
        setOrdenes((previas) => previas.map((item) => (item.id === orden.id ? orden : item)));
        setDetalleDe((previa) => (previa && previa.id === orden.id ? orden : previa));
    };

    /** Las asignaciones vigentes; las retiradas se muestran aparte porque conservan sus horas. */
    const asignadosVigentes = useMemo(() => (detalleDe?.mecanicos ?? []).filter((item) => esAsignacionVigente(item.estadoActividad)), [detalleDe]);
    const retirados = useMemo(() => (detalleDe?.mecanicos ?? []).filter((item) => !esAsignacionVigente(item.estadoActividad)), [detalleDe]);

    /** Criterio 4 del #67: en los cuatro estados finales no se cambia nada. */
    const puedeCambiarAsignaciones = Boolean(detalleDe) && !soloLectura && sePuedenCambiarAsignaciones(detalleDe?.estado ?? null);

    /** La respuesta trae la orden completa: reemplazarla refresca el detalle **sin recargar** (criterio 5). */
    const reemplazar = (orden: OrdenDeTrabajo) => {
        setOrdenes((previas) => previas.map((item) => (item.id === orden.id ? orden : item)));
        setDetalleDe((previa) => (previa && previa.id === orden.id ? orden : previa));
    };

    /**
     * El error de una operación de línea.
     *
     * El 409 del criterio 4 se distingue **por su literal**, que es lo que la API garantiza, y se
     * muestra con la explicación de que hace falta el permiso: sin eso el usuario reintenta la misma
     * cantidad esperando otro resultado.
     */
    const mostrarFalloDeLinea = (excepcion: unknown) => {
        const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

        toast.current?.show({
            severity: detalle === MENSAJE_EXISTENCIA_INSUFICIENTE ? 'warn' : 'error',
            summary: detalle === MENSAJE_EXISTENCIA_INSUFICIENTE ? MENSAJE_EXISTENCIA_INSUFICIENTE : MENSAJE_ACTUALIZACION_FALLIDA,
            detail: detalle === MENSAJE_EXISTENCIA_INSUFICIENTE ? DETALLE_AUTORIZACION_REQUERIDA : detalle,
            life: 8000
        });
    };


    const agregarLinea = async (que: 'servicio' | 'repuesto') => {
        if (!detalleDe) {
            return;
        }

        const cantidad = que === 'servicio' ? cantidadServicio : cantidadRepuesto;
        const referencia = que === 'servicio' ? servicioElegido : productoElegido;

        if (!referencia || !cantidad || cantidad <= 0) {
            return;
        }

        setGuardandoLinea(true);

        try {
            const actualizada =
                que === 'servicio'
                    ? await ordenesService.agregarServicio(detalleDe.id, { servicioId: referencia, cantidad })
                    : await ordenesService.agregarRepuesto(detalleDe.id, { productoId: referencia, cantidad });

            reemplazarOrden(actualizada);

            if (que === 'servicio') {
                setServicioElegido(null);
                setCantidadServicio(1);
            } else {
                setProductoElegido(null);
                setCantidadRepuesto(1);
            }

            toast.current?.show({ severity: 'success', summary: MENSAJE_ORDEN_ACTUALIZADA, life: 4000 });
        } catch (excepcion) {
            mostrarFalloDeLinea(excepcion);
        } finally {
            setGuardandoLinea(false);
        }
    };

    const abrirEntrega = (autorizando = false) => {
        setModoAutorizacion(autorizando);
        setMotivoAutorizacion('');
        /* El mínimo del campo sale del contexto, así que se precarga con el kilometraje de ingreso. */
        setKilometrajeSalida(contextoEntrega?.kilometrajeIngreso ?? null);
        setPersonaRecibe('');
        setEstadoPagoId(contextoEntrega?.estadosPago[0]?.estadoPagoId ?? null);
        setTrabajosConfirmados(false);
        setAceptacionCliente(false);
        setObservacionesEntrega('');
        setRecomendaciones('');
        setProximaFechaServicio(null);
        setErroresEntrega({});
        setEntregaVisible(true);
    };


    const confirmarQuitarLinea = (que: 'servicio' | 'repuesto', lineaId: number) => {
        if (!detalleDe) {
            return;
        }

        confirmDialog({
            message: CONFIRMAR_QUITAR_LINEA,
            header: 'Quitar línea',
            icon: 'pi pi-question-circle',
            acceptLabel: 'Quitar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setGuardandoLinea(true);

                try {
                    reemplazarOrden(
                        que === 'servicio' ? await ordenesService.quitarServicio(detalleDe.id, lineaId) : await ordenesService.quitarRepuesto(detalleDe.id, lineaId)
                    );
                    toast.current?.show({ severity: 'success', summary: MENSAJE_ORDEN_ACTUALIZADA, life: 4000 });
                } catch (excepcion) {
                    mostrarFalloDeLinea(excepcion);
                } finally {
                    setGuardandoLinea(false);
                }
            }
        });
    };

    /** Criterios 1, 2 y 5 del #67. */
    const asignarMecanicos = async () => {
        if (!detalleDe || seleccionados.length === 0) {
            return;
        }

        setAsignando(true);

        try {
            reemplazar(await ordenesService.asignarMecanicos(detalleDe.id, seleccionados));
            setSeleccionados([]);
            toast.current?.show({ severity: 'success', summary: MENSAJE_MECANICOS_ASIGNADOS, life: 4000 });
        } catch (excepcion) {
            /* El literal del criterio 2 llega como 409 y se muestra tal cual. */
            toast.current?.show({ severity: 'error', summary: MENSAJE_ASIGNACION_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setAsignando(false);
        }
    };

    /**
     * Criterio 3 del #67.
     *
     * La advertencia se decide **con el dato que la API ya mandó** —`tieneActividad`, la misma
     * condición que el procedimiento— y la confirmación **viaja en la petición**: la pantalla no
     * «acepta por su cuenta», le dice al servidor que el usuario aceptó. Sin eso, un `curl` evade el
     * criterio.
     */
    const confirmarRetiro = (mecanico: MecanicoDeOrden) => {
        if (!detalleDe) {
            return;
        }

        const conActividad = tieneActividad(mecanico);

        const quitar = async () => {
            setAsignando(true);

            try {
                reemplazar(await ordenesService.quitarMecanico(detalleDe.id, mecanico.empleadoId, conActividad));
                toast.current?.show({ severity: 'success', summary: MENSAJE_MECANICO_RETIRADO, detail: mecanico.nombre, life: 4000 });
            } catch (excepcion) {
                toast.current?.show({ severity: 'error', summary: MENSAJE_RETIRO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
            } finally {
                setAsignando(false);
            }
        };

        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{conActividad ? CONFIRMAR_RETIRO_CON_ACTIVIDAD : CONFIRMAR_RETIRO}</span>
                    {conActividad && <small className="text-500">{DETALLE_RETIRO_CON_ACTIVIDAD}</small>}
                </div>
            ),
            header: 'Quitar mecánico',
            icon: conActividad ? 'pi pi-exclamation-triangle' : 'pi pi-question-circle',
            acceptLabel: 'Quitar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho y el literal del criterio 3 es largo. */
            style: { maxWidth: '32rem' },
            accept: quitar
        });
    };

    /**
     * Aprobación (#66, criterios 2 a 5).
     *
     * La confirmación lleva **el literal exacto** del criterio 2 y todo el trabajo va dentro de
     * `accept`: cancelar no dispara nada. El `maxWidth` es la trampa §11.1 de la guía —`confirmDialog`
     * no tiene tope de ancho y con la segunda línea se estiraría de borde a borde—.
     *
     * Criterio 4 sin recargar: la respuesta trae la orden con su historial ya actualizado, así que se
     * reemplaza en la lista y en el detalle abierto. Criterio 5: el `catch` **no toca el estado
     * local**, así que la orden se queda como estaba.
     */
    const confirmarAprobacion = (orden: OrdenDeTrabajo) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_APROBACION}</span>
                    <small className="text-500">{DETALLE_APROBACION}</small>
                </div>
            ),
            header: 'Aprobar orden de trabajo',
            icon: 'pi pi-check-circle',
            acceptLabel: 'Aprobar',
            rejectLabel: 'Cancelar',
            style: { maxWidth: '32rem' },
            accept: async () => {
                setAprobando(true);

                try {
                    const aprobada = await ordenesService.aprobar(orden.id);

                    setOrdenes((previas) => previas.map((item) => (item.id === aprobada.id ? aprobada : item)));
                    setDetalleDe((previa) => (previa && previa.id === aprobada.id ? aprobada : previa));

                    toast.current?.show({ severity: 'success', summary: MENSAJE_APROBADA, detail: aprobada.codigo, life: 4000 });
                } catch (excepcion) {
                    /* El rechazo del criterio 3 llega como 409 con su literal y se muestra tal cual. */
                    toast.current?.show({
                        severity: 'error',
                        summary: MENSAJE_APROBACION_FALLIDA,
                        detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                        life: 8000
                    });
                } finally {
                    setAprobando(false);
                }
            }
        });
    };

    /**
     * Consumo de repuestos (#70, criterios 2, 4 y 5).
     *
     * La confirmación dice **que el descuento no se revierte desde la pantalla**, porque es cierto: lo
     * que queda es un movimiento de inventario, y deshacerlo es otra operación.
     *
     * El literal del criterio 2 llega como 409 y se muestra con la explicación de que la autorización
     * **es un permiso**: sin eso, el usuario reintenta esperando otro resultado.
     *
     * Y la alerta del criterio 5 sale de la respuesta —`bajoMinimo`—, que es lo único que hoy se puede
     * hacer: **no hay tabla de alertas** y persistirla es el #91.
     */
    const confirmarConsumo = () => {
        if (!detalleDe) {
            return;
        }
        if (pendientes.length === 0) {
            toast.current?.show({ severity: 'info', summary: MENSAJE_SIN_PENDIENTES_DE_CONSUMO, life: 4000 });
            return;
        }

        /* Con una sola bodega no hay nada que preguntar: se manda la que hay. */
        const unica = bodegas.length === 1 ? bodegas[0].id : null;
        const elegida = bodegaDeSalida ?? unica;

        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CONSUMO}</span>
                    <small className="text-500">{DETALLE_CONSUMO}</small>
                    {bodegas.length > 1 && (
                        <div className="flex flex-column gap-1 mt-2">
                            <label htmlFor="bodegaSalida" className="text-sm">
                                {ETIQUETA_BODEGA_DE_SALIDA}
                            </label>
                            <Dropdown
                                inputId="bodegaSalida"
                                value={elegida}
                                options={bodegas}
                                optionLabel="nombre"
                                optionValue="id"
                                onChange={(evento) => setBodegaDeSalida(evento.value ?? null)}
                                placeholder="Bodega por omisión de cada producto"
                                showClear
                                className="w-full"
                            />
                            <small className="text-500">{AVISO_BODEGA_DE_SALIDA}</small>
                        </div>
                    )}
                </div>
            ),
            header: 'Consumir repuestos',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Consumir',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setConsumiendo(true);

                try {
                    const actualizada = await ordenesService.consumirRepuestos(detalleDe.id, elegida ?? undefined);

                    setOrdenes((previas) => previas.map((item) => (item.id === actualizada.id ? actualizada : item)));
                    setDetalleDe((previa) => (previa && previa.id === actualizada.id ? actualizada : previa));

                    toast.current?.show({ severity: 'success', summary: MENSAJE_CONSUMO_REGISTRADO, life: 4000 });

                    /* Criterio 5: un aviso por producto que quedó en o bajo el mínimo. */
                    actualizada.repuestos
                        .filter((linea) => linea.bajoMinimo)
                        .forEach((linea) => {
                            toast.current?.show({
                                severity: 'warn',
                                summary: `${linea.nombre ?? 'El producto'} ${AVISO_BAJO_MINIMO}`,
                                detail: `Existencia ${linea.existencia ?? 0} · mínimo ${linea.existenciaMinima ?? 0}`,
                                life: 10000
                            });
                        });
                } catch (excepcion) {
                    const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

                    toast.current?.show({
                        severity: 'error',
                        summary: detalle === MENSAJE_EXISTENCIA_INSUFICIENTE ? MENSAJE_EXISTENCIA_INSUFICIENTE : MENSAJE_CONSUMO_FALLIDO,
                        detail: detalle === MENSAJE_EXISTENCIA_INSUFICIENTE ? DETALLE_AUTORIZACION_INVENTARIO : detalle,
                        life: 8000
                    });
                } finally {
                    setConsumiendo(false);
                }
            }
        });
    };

    /** Criterios 1 a 5 del #76. Las validaciones son **espejo** de las del procedimiento. */
    const guardarEntrega = () => {
        if (!detalleDe) {
            return;
        }

        const nuevos: typeof erroresEntrega = {};

        /* Criterio 3 del #77: el motivo, sólo en el modo autorización. */
        if (modoAutorizacion && !motivoAutorizacion.trim()) {
            nuevos.motivo = MENSAJE_MOTIVO_REQUERIDO;
        }

        if (kilometrajeSalida === null) {
            nuevos.kilometrajeSalida = MENSAJE_CAMPOS_OBLIGATORIOS;
        } else if (contextoEntrega?.kilometrajeIngreso !== null && contextoEntrega?.kilometrajeIngreso !== undefined && kilometrajeSalida < contextoEntrega.kilometrajeIngreso) {
            /* Criterio 2: **rechaza**. No hay marca de confirmación, al contrario del #53. */
            nuevos.kilometrajeSalida = MENSAJE_KILOMETRAJE_MENOR;
        }

        if (!personaRecibe.trim()) {
            nuevos.personaRecibe = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!estadoPagoId) {
            nuevos.estadoPagoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* Criterio 3: los dos juntos, con el literal que el criterio nombra en una sola frase. */
        if (!trabajosConfirmados || !aceptacionCliente) {
            nuevos.confirmaciones = MENSAJE_FALTAN_CONFIRMACIONES;
        }

        setErroresEntrega(nuevos);

        if (Object.keys(nuevos).length > 0 || kilometrajeSalida === null || !estadoPagoId) {
            return;
        }

        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_ENTREGA}</span>
                    <small className="text-500">{DETALLE_ENTREGA}</small>
                </div>
            ),
            header: 'Registrar entrega',
            icon: 'pi pi-check-circle',
            acceptLabel: 'Registrar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setRegistrandoEntrega(true);

                try {
                    const comun = {
                        kilometrajeSalida,
                        personaRecibe: personaRecibe.trim(),
                        estadoPagoId,
                        aceptacionCliente,
                        trabajosConfirmados,
                        observaciones: observacionesEntrega.trim() || undefined,
                        recomendaciones: recomendaciones.trim() || undefined,
                        proximaFechaServicio: proximaFechaServicio ? proximaFechaServicio.toISOString().slice(0, 10) : undefined
                    };

                    /*
                     * **Dos endpoints, un formulario.** La autorización no es otra operación: es la
                     * misma con una excepción encima, y por eso el diálogo es el mismo con un campo más.
                     */
                    const registrada = modoAutorizacion
                        ? await entregasService.autorizarConPendientes(detalleDe.id, { ...comun, motivoAutorizacion: motivoAutorizacion.trim() })
                        : await entregasService.registrar(detalleDe.id, comun);

                    setEntrega(registrada);
                    setEntregaVisible(false);
                    toast.current?.show({
                        severity: 'success',
                        summary: modoAutorizacion ? MENSAJE_ENTREGA_AUTORIZADA : MENSAJE_ENTREGA_REGISTRADA,
                        detail: registrada.codigoOrden,
                        life: 4000
                    });

                    /* Criterio 4: la orden quedó `'Entregada'`, así que la lista se refresca. */
                    await cargar();
                } catch (excepcion) {
                    /*
                     * Criterio 5: el literal **y los datos intactos** — el diálogo no se cierra, que es
                     * lo que el #53 y el #60 ya hacen.
                     */
                    toast.current?.show({
                        severity: 'error',
                        summary: modoAutorizacion ? MENSAJE_AUTORIZACION_FALLIDA : MENSAJE_ENTREGA_FALLIDA,
                        detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                        life: 8000
                    });
                } finally {
                    setRegistrandoEntrega(false);
                }
            }
        });
    };
    /**
     * Los destinos que la pantalla ofrece: **la tabla del front espejada con los ids del servidor**.
     *
     * `destinosDesde` decide por nombre —que es lo que la máquina del procedimiento usa— y acá se
     * resuelve el id, para no volver a mandar un id inventado por el front.
     */
    const destinosPosibles = useMemo(() => {
        const nombres = destinosDesde(detalleDe?.estado ?? null);

        return estados.filter((estado) => nombres.some((nombre) => nombre.toLowerCase() === estado.nombre.toLowerCase()));
    }, [detalleDe, estados]);

    const cerrarCambio = () => {
        setCambioVisible(false);
        setEstadoDestino(null);
        setObservacionEstado('');
        setErroresEstado({});
    };

    /**
     * Abre el diálogo de actividad **con lo que la asignación ya tiene** (#69).
     *
     * §2.a: una actividad por mecánico y por orden, así que volver a registrar es **corregir**. Precargar
     * lo anterior es lo que hace que corregir sólo las horas no borre la fecha de inicio.
     */
    const abrirActividad = (mecanico: MecanicoDeOrden) => {
        setActividadDe(mecanico);
        setActividadRealizada(mecanico.actividad ?? '');
        setFechaInicio(mecanico.fechaInicio ? new Date(mecanico.fechaInicio) : null);
        setFechaFin(mecanico.fechaFin ? new Date(mecanico.fechaFin) : null);
        /*
         * **Las horas no se precargan**: desde el cambio del #69 el registro **suma** a lo que la
         * asignación ya tiene, así que este campo es «cuántas horas agrego», no el total. Precargarlas
         * las duplicaría en el primer guardado.
         */
        setHorasTrabajadas(null);
        setCostoHora(mecanico.costoHora);
        setEstadoActividad(mecanico.estadoActividad);
        setObservacionesActividad(mecanico.observaciones ?? '');
        setErroresActividad({});
    };

    const cerrarActividad = () => setActividadDe(null);

    /** Criterios 1 a 4 del #69. Las validaciones son **espejo** de las del procedimiento. */
    const guardarActividad = async () => {
        if (!detalleDe || !actividadDe) {
            return;
        }

        const nuevos: typeof erroresActividad = {};

        if (!actividadRealizada.trim()) {
            nuevos.actividadRealizada = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* Criterio 3: el literal exacto, y **antes** de llamar a la API. */
        if (!horasTrabajadas || horasTrabajadas <= 0) {
            nuevos.horasTrabajadas = MENSAJE_HORAS_INVALIDAS;
        }

        /* Criterio 2: sólo se compara cuando vienen las dos —una actividad sin cerrar es normal—. */
        if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
            nuevos.fechaFin = MENSAJE_FECHAS_INVERTIDAS;
        }

        /*
         * Espejo de la validación nueva del procedimiento: `'Finalizada'` **exige fecha de fin**,
         * porque la lista de pendientes del #77 cuenta como abierta la actividad sin ella —y el
         * usuario descubría el bloqueo dos pantallas después, al intentar entregar—.
         */
        if (estadoActividad === 'Finalizada' && !fechaFin && !actividadDe.fechaFin) {
            nuevos.fechaFin = MENSAJE_FECHA_FIN_REQUERIDA;
        }

        setErroresActividad(nuevos);

        if (Object.keys(nuevos).length > 0 || !horasTrabajadas) {
            return;
        }

        setRegistrandoActividad(true);

        try {
            const actualizada = await ordenesService.registrarActividad(detalleDe.id, {
                empleadoId: actividadDe.empleadoId,
                actividadRealizada: actividadRealizada.trim(),
                fechaInicio: fechaInicio ? fechaInicio.toISOString() : undefined,
                fechaFin: fechaFin ? fechaFin.toISOString() : undefined,
                horasTrabajadas,
                costoHora: costoHora ?? 0,
                estadoActividad: estadoActividad ?? undefined,
                observaciones: observacionesActividad.trim() || undefined
            });

            /* Criterio 4: la respuesta trae el total ya recalculado, así que el detalle no recarga. */
            setOrdenes((previas) => previas.map((item) => (item.id === actualizada.id ? actualizada : item)));
            setDetalleDe((previa) => (previa && previa.id === actualizada.id ? actualizada : previa));

            toast.current?.show({ severity: 'success', summary: MENSAJE_ACTIVIDAD_REGISTRADA, life: 4000 });
            cerrarActividad();
        } catch (excepcion) {
            /*
             * El 403 del criterio 5 llega con su literal y se muestra tal cual: la pantalla no puede
             * saber si el usuario está asignado —eso lo resuelve la API con la sesión—, así que no
             * intenta adivinarlo y muestra lo que el servidor contestó.
             */
            toast.current?.show({ severity: 'error', summary: MENSAJE_ACTIVIDAD_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setRegistrandoActividad(false);
        }
    };

    /** Criterios 1, 2 y 5 del #71. */
    const guardarCambioDeEstado = () => {
        if (!detalleDe) {
            return;
        }

        const nuevos: typeof erroresEstado = {};

        if (!estadoDestino) {
            nuevos.estadoDestino = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* Criterio 2: obligatoria por criterio, no por columna. */
        if (!observacionEstado.trim()) {
            nuevos.observaciones = MENSAJE_OBSERVACION_REQUERIDA;
        }

        setErroresEstado(nuevos);

        if (Object.keys(nuevos).length > 0 || !estadoDestino) {
            return;
        }

        confirmDialog({
            message: CONFIRMAR_CAMBIO_DE_ESTADO,
            header: 'Cambiar estado',
            icon: 'pi pi-question-circle',
            acceptLabel: 'Cambiar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setCambiandoEstado(true);

                try {
                    const actualizada = await ordenesService.cambiarEstado(detalleDe.id, {
                        estadoOrdenId: estadoDestino,
                        observaciones: observacionEstado.trim()
                    });

                    setOrdenes((previas) => previas.map((item) => (item.id === actualizada.id ? actualizada : item)));
                    setDetalleDe(actualizada);
                    setHistorial(await ordenesService.listarHistorial(actualizada.id));

                    toast.current?.show({ severity: 'success', summary: MENSAJE_ESTADO_CAMBIADO, detail: actualizada.estado ?? '', life: 4000 });
                    cerrarCambio();
                } catch (excepcion) {
                    /*
                     * Criterio 5: **el estado original se mantiene**. No hay nada que revertir en la
                     * pantalla porque el estado local sólo se toca con la respuesta correcta.
                     *
                     * El 409 de una transición no permitida —o de un destino con acción propia— llega
                     * con su literal y se muestra tal cual.
                     */
                    toast.current?.show({ severity: 'error', summary: MENSAJE_CAMBIO_ESTADO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                } finally {
                    setCambiandoEstado(false);
                }
            }
        });
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Órdenes de trabajo</h5>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    {/* §11.5: los ids del filtro **vienen del servidor**, no de una constante del front. */}
                    <Dropdown
                        value={estadoFiltrado}
                        options={estados}
                        optionLabel="nombre"
                        optionValue="estadoOrdenId"
                        onChange={(evento) => setEstadoFiltrado(evento.value ?? null)}
                        placeholder="Todos los estados"
                        showClear
                    />
                    <Dropdown
                        value={prioridadFiltrada}
                        options={PRIORIDADES}
                        optionLabel="etiqueta"
                        optionValue="valor"
                        onChange={(evento) => setPrioridadFiltrada(evento.value ?? null)}
                        placeholder="Toda prioridad"
                        showClear
                    />
                    {/* #72, criterio 2: cliente, mecánico y rango, los tres que faltaban. */}
                    <Dropdown
                        value={clienteFiltrado}
                        options={clientes}
                        optionLabel="nombre"
                        optionValue="id"
                        onChange={(evento) => setClienteFiltrado(evento.value ?? null)}
                        placeholder="Todo cliente"
                        showClear
                        filter
                    />
                    <Dropdown
                        value={mecanicoFiltrado}
                        options={mecanicos}
                        optionLabel="nombre"
                        optionValue="id"
                        onChange={(evento) => setMecanicoFiltrado(evento.value ?? null)}
                        placeholder="Todo mecánico"
                        showClear
                        filter
                    />
                    {/*
                      * El calendario manda **días**, no instantes: la API traduce el borde del día del
                      * taller a UTC. Ver el comentario de `cargar`.
                      */}
                    <Calendar
                        value={rango as Date[] | null}
                        onChange={(evento) => setRango((evento.value as (Date | null)[]) ?? null)}
                        selectionMode="range"
                        readOnlyInput
                        showIcon
                        dateFormat="dd/mm/yy"
                        placeholder="Rango de apertura"
                    />
                    {/*
                      * Criterio 4: el atajo del Mecánico. **No se ofrece** si el usuario no tiene
                      * empleado vinculado, y eso no es un error (§2.d).
                      */}
                    {empleadoPropio ? (
                        <Button
                            label={ETIQUETA_MIS_ORDENES}
                            icon="pi pi-user"
                            outlined={!misOrdenesActivo}
                            onClick={alternarMisOrdenes}
                            tooltip={misOrdenesActivo ? 'Quitar el filtro' : undefined}
                        />
                    ) : null}
                    {!soloLectura && <Button label="Nueva orden" icon="pi pi-plus" onClick={() => setDialogoVisible(true)} />}
                </div>
            </div>
            <div className="flex flex-wrap align-items-center gap-3">
                <span className="text-500 text-sm">
                    {ordenes.length} {ordenes.length === 1 ? 'orden' : 'órdenes'}
                </span>
                {/*
                  * §2.c: **leyenda además del tag**. Un resaltado sin explicación obliga a adivinar qué
                  * significa el color, y el color solo no es accesible —lo que el #64 arregló en su
                  * lista—.
                  */}
                {ordenes.some((orden) => orden.estaAtrasada) && <span className="text-500 text-sm">{LEYENDA_ATRASADA}</span>}
                {!empleadoPropio && <span className="text-500 text-sm">{AVISO_SIN_EMPLEADO_VINCULADO}</span>}
            </div>
        </div>
    );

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
                        value={ordenes}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        /*
                         * #292 (RF-078/TRV-03): lazy de verdad — búsqueda, orden y paginación los
                         * resuelve `sp_OrdenesTrabajo_Listar` en la base.
                         */
                        lazy
                        first={primeraFila}
                        rows={tamanioPagina}
                        totalRecords={total}
                        onPage={alPaginar}
                        onSort={alOrdenar}
                        sortField={campoOrden}
                        sortOrder={direccionOrden}
                        /*
                          * Criterio 3: el resaltado de la fila. Va junto con el tag de la columna de
                          * estado —el color solo no alcanza— y la clase se define en el tema, no con un
                          * estilo suelto.
                          */
                        rowClassName={(fila: OrdenDeTrabajo) => (fila.estaAtrasada ? 'surface-100' : '')}
                        paginator
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(evento) => setDetalleDe(evento.value as OrdenDeTrabajo)}
                    >
                        <Column field="codigo" header="Número" />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column field="placa" header="Vehículo" body={(fila: OrdenDeTrabajo) => `${fila.placa}${fila.marca ? ` · ${fila.marca}` : ''}`} />
                        <Column field="fechaApertura" header="Apertura" body={(fila: OrdenDeTrabajo) => enFecha(fila.fechaApertura)} sortable />
                        <Column field="fechaEstimadaEntrega" header="Entrega estimada" body={(fila: OrdenDeTrabajo) => enFecha(fila.fechaEstimadaEntrega)} />
                        <Column field="prioridad" header="Prioridad" body={(fila: OrdenDeTrabajo) => <Tag value={fila.prioridad} severity={severidadDePrioridad(fila.prioridad)} />} />
                        {/*
                          * Criterio 1: los mecánicos asignados. Como chips y no como texto: la API los
                          * manda en arreglo justamente para esto (§2.a).
                          */}
                        <Column
                            header="Mecánicos"
                            body={(fila: OrdenDeTrabajo) =>
                                fila.mecanicos.length === 0 ? (
                                    <span className="text-500">{SIN_MECANICOS_ASIGNADOS}</span>
                                ) : (
                                    <div className="flex flex-wrap gap-1">
                                        {fila.mecanicos.map((mecanico) => (
                                            <Tag key={mecanico.empleadoId} value={mecanico.nombre} />
                                        ))}
                                    </div>
                                )
                            }
                        />
                        {/* Criterio 1: el total, **calculado por la API** con la fórmula del #43 y el #47. */}
                        <Column field="total" header="Total" body={(fila: OrdenDeTrabajo) => enColones(fila.total)} />
                        <Column
                            field="estado"
                            header="Estado"
                            body={(fila: OrdenDeTrabajo) => (
                                <div className="flex flex-wrap align-items-center gap-1">
                                    <Tag value={fila.estado ?? '—'} severity={severidadDeEstado(fila.estado)} />
                                    {/* Criterio 3: **tag además del color de la fila**, por accesibilidad. */}
                                    {fila.estaAtrasada && <Tag value={ETIQUETA_ATRASADA} severity="danger" icon="pi pi-clock" />}
                                </div>
                            )}
                            sortable
                        />
                        <Column field="codigoCotizacion" header="Cotización" body={(fila: OrdenDeTrabajo) => fila.codigoCotizacion ?? '—'} />
                        {/*
                          * Criterio 1 del #66: el botón depende **del permiso y del estado**. Sin el
                          * permiso la columna no se arma; con el permiso, sólo las órdenes que se
                          * pueden aprobar muestran el botón (§2.a).
                          */}
                        <Column
                            header="Acciones"
                            headerStyle={{ width: '10rem' }}
                            body={(fila: OrdenDeTrabajo) =>
                                puedeAprobar && sePuedeAprobar(fila.estado) ? (
                                    <Button
                                        label="Aprobar"
                                        icon="pi pi-check"
                                        size="small"
                                        outlined
                                        loading={aprobando}
                                        onClick={(evento) => {
                                            /* La grilla tiene `selectionMode="single"`: sin esto el clic abriría también el detalle. */
                                            evento.stopPropagation();
                                            confirmarAprobacion(fila);
                                        }}
                                    />
                                ) : null
                            }
                        />
                    </DataTable>
                </div>
            </div>

            {/* --- El alta (criterios 1 a 5) --- */}
            <Dialog header="Nueva orden de trabajo" visible={dialogoVisible} style={{ width: '50rem' }} breakpoints={{ '960px': '95vw' }} modal onHide={cerrarDialogo}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarDialogo} disabled={guardando} />
                        <Button label="Crear orden" icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    {/*
                     * §2.a: el aviso que explica **por qué** la cotización es obligatoria. Es un dato
                     * del esquema, no una regla que el taller eligió, y decirlo evita que alguien
                     * busque el botón de «orden sin cotización» que el requerimiento promete.
                     */}
                    <div className="col-12">
                        <Message severity="info" className="w-full" text={AVISO_COTIZACION_OBLIGATORIA} />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="cotizacion">Cotización aprobada *</label>
                        <Dropdown
                            id="cotizacion"
                            value={cotizacionId}
                            options={aprobadas}
                            optionValue="id"
                            optionLabel="codigo"
                            itemTemplate={(item: Cotizaciones) => (
                                <div className="flex flex-column">
                                    <span>
                                        {item.codigo} · {item.estado}
                                    </span>
                                    <small className="text-500">
                                        {item.clienteNombre} · {item.placa} · {enColones(item.total)}
                                    </small>
                                </div>
                            )}
                            onChange={(evento) => setCotizacionId(evento.value ?? null)}
                            placeholder={aprobadas.length > 0 ? 'Seleccione la cotización de origen' : MENSAJE_SIN_COTIZACIONES_APROBADAS}
                            disabled={aprobadas.length === 0}
                            className="w-full"
                            filter
                        />
                        {errores.cotizacionId && <small className="p-error block mt-1">{errores.cotizacionId}</small>}
                    </div>

                    {elegida && (
                        <>
                            {/* Criterio 1: cliente y vehículo. **No editables**: salen de la cotización. */}
                            <div className="field col-12 md:col-6">
                                <label>Cliente</label>
                                <InputText value={elegida.clienteNombre} readOnly className="w-full" />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label>Vehículo</label>
                                <InputText value={`${elegida.placa}${elegida.marca ? ` · ${elegida.marca}` : ''}${elegida.modelo ? ` ${elegida.modelo}` : ''}`} readOnly className="w-full" />
                            </div>
                        </>
                    )}

                    <div className="field col-12 md:col-6">
                        <label htmlFor="entrega">Entrega estimada *</label>
                        <Calendar
                            inputId="entrega"
                            value={fechaEstimadaEntrega}
                            onChange={(evento) => setFechaEstimadaEntrega((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            showIcon
                            className="w-full"
                        />
                        {errores.fechaEstimadaEntrega && <small className="p-error block mt-1">{errores.fechaEstimadaEntrega}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="prioridad">Prioridad</label>
                        {/* §2.f: los tres valores exactos del CHECK, o la base rebota con su propio error. */}
                        <Dropdown id="prioridad" value={prioridad} options={PRIORIDADES} optionLabel="etiqueta" optionValue="valor" onChange={(evento) => setPrioridad(evento.value)} className="w-full" />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="observaciones">Observaciones</label>
                        <InputTextarea id="observaciones" value={observaciones} onChange={(evento) => setObservaciones(evento.target.value)} rows={2} maxLength={300} className="w-full" autoResize />
                    </div>

                    {/* Criterio 2: las líneas autorizadas, en modo lectura — lo que se va a trabajar. */}
                    {elegida && (
                        <div className="col-12">
                            <Divider />
                            <h6>Trabajo autorizado</h6>
                            {lineas.servicios.length === 0 && lineas.repuestos.length === 0 && (
                                <Message severity="warn" className="w-full" text="La cotización elegida no tiene líneas aprobadas: la orden se crearía vacía." />
                            )}
                            {lineas.servicios.length > 0 && (
                                <DataTable value={lineas.servicios} dataKey="servicioId" responsiveLayout="scroll" className="mb-3">
                                    <Column field="nombre" header="Mano de obra" />
                                    <Column field="cantidad" header="Horas" />
                                    <Column header="Precio por hora" body={(fila) => enColones(fila.precioUnitario)} />
                                </DataTable>
                            )}
                            {lineas.repuestos.length > 0 && (
                                <DataTable value={lineas.repuestos} dataKey="productoId" responsiveLayout="scroll">
                                    <Column field="nombre" header="Repuesto" />
                                    <Column field="cantidad" header="Cantidad" />
                                    <Column header="Precio" body={(fila) => enColones(fila.precioUnitario)} />
                                </DataTable>
                            )}
                        </div>
                    )}
                </div>
            </Dialog>

            {/* --- El detalle --- */}
            <Dialog header={detalleDe?.codigo ?? 'Orden'} visible={Boolean(detalleDe)} style={{ width: '50rem' }} breakpoints={{ '960px': '95vw' }} modal onHide={() => setDetalleDe(null)}>
                {detalleDe && (
                    <div className="flex flex-column gap-3">
                        <div className="flex flex-wrap align-items-center gap-2">
                            <Tag value={detalleDe.estado ?? '—'} severity={severidadDeEstado(detalleDe.estado)} />
                            <Tag value={detalleDe.prioridad} severity={severidadDePrioridad(detalleDe.prioridad)} />
                            {puedeAprobar && sePuedeAprobar(detalleDe.estado) && (
                                <Button label="Aprobar" icon="pi pi-check" size="small" loading={aprobando} onClick={() => confirmarAprobacion(detalleDe)} className="ml-auto" />
                            )}

                            {/*
                              * #71: el botón sólo cuando hay a dónde ir. En un estado terminal no se
                              * muestra —`Entregada` y `Cancelada` no admiten más cambios— en vez de
                              * abrir un diálogo con el desplegable vacío.
                              */}
                            {!soloLectura && destinosPosibles.length > 0 && (
                                <Button label="Cambiar estado" icon="pi pi-sync" size="small" outlined className="ml-auto" onClick={() => setCambioVisible(true)} />
                            )}
                        </div>
                        <div className="grid">
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Cliente</small>
                                {detalleDe.clienteNombre}
                            </div>
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Vehículo</small>
                                {detalleDe.placa}
                                {detalleDe.marca ? ` · ${detalleDe.marca}` : ''}
                                {detalleDe.modelo ? ` ${detalleDe.modelo}` : ''}
                            </div>
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Apertura</small>
                                {enFechaHora(detalleDe.fechaApertura)}
                            </div>
                            <div className="col-12 md:col-6">
                                <small className="text-500 block">Entrega estimada</small>
                                {enFecha(detalleDe.fechaEstimadaEntrega)}
                            </div>
                            <div className="col-12">
                                <small className="text-500 block">Cotización de origen</small>
                                {detalleDe.codigoCotizacion ?? '—'}
                            </div>
                            {detalleDe.observaciones && (
                                <div className="col-12">
                                    <small className="text-500 block">Observaciones</small>
                                    {detalleDe.observaciones}
                                </div>
                            )}
                        </div>

                        <Divider />

                        {/*
                          * #68: en los cuatro estados terminales las líneas se ven pero no se tocan. Se
                          * dice **por qué** faltan los controles, en vez de dejar botones que van a
                          * rebotar con un 409.
                          */}
                        {!puedeEditarLineas && !soloLectura && <Message severity="info" className="w-full" text={MENSAJE_ORDEN_NO_EDITABLE} />}

                        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                            <h6 className="m-0">Mano de obra</h6>
                            {/*
                              * §2.a del #68: **no hay columna de descuento por línea**. Se dice en la
                              * pantalla en vez de callarlo, porque el criterio 1 lo promete y meterlo
                              * en el precio unitario haría mentir al historial del vehículo (#47).
                              */}
                            <small className="text-500">{AVISO_SIN_DESCUENTO_POR_LINEA}</small>
                        </div>

                        {puedeEditarLineas && (
                            <div className="flex flex-column sm:flex-row gap-2">
                                <Dropdown
                                    value={servicioElegido}
                                    options={catalogo.servicios}
                                    optionLabel="nombre"
                                    optionValue="servicioId"
                                    itemTemplate={(item: OpcionDeServicioDeOrden) => (
                                        <div className="flex flex-column">
                                            <span>{item.nombre}</span>
                                            <small className="text-500">{enColones(item.precio)}</small>
                                        </div>
                                    )}
                                    onChange={(evento) => setServicioElegido(evento.value ?? null)}
                                    placeholder="Servicio del catálogo"
                                    className="w-full"
                                    filter
                                />
                                {/*
                                  * §11.1 de la guía: `InputNumber` **confirma al perder el foco**. Con
                                  * `onValueChange` el estado sigue al valor sin esperar el blur, así que
                                  * apretar «Agregar» manda lo que el usuario ve, no lo anterior.
                                  */}
                                <InputNumber
                                    value={cantidadServicio}
                                    onValueChange={(evento) => setCantidadServicio(evento.value ?? null)}
                                    min={0.01}
                                    maxFractionDigits={2}
                                    showButtons
                                    placeholder="Horas"
                                    inputClassName="w-6rem"
                                />
                                <Button label="Agregar" icon="pi pi-plus" onClick={() => agregarLinea('servicio')} loading={guardandoLinea} disabled={!servicioElegido} />
                            </div>
                        )}

                        {detalleDe.servicios.length === 0 ? (
                            <span className="text-500">{SIN_SERVICIOS}</span>
                        ) : (
                            <DataTable value={detalleDe.servicios} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Servicio" />
                                <Column field="cantidad" header="Horas" />
                                {/* Criterio 3: el precio es **el de la línea**, no el del catálogo de hoy. */}
                                <Column header="Precio por hora" body={(fila: ServicioDeOrden) => enColones(fila.precioUnitario)} />
                                <Column header="Importe" body={(fila: ServicioDeOrden) => enColones((fila.cantidad ?? 0) * (fila.precioUnitario ?? 0))} />
                                <Column
                                    header=""
                                    headerStyle={{ width: '6rem' }}
                                    body={(fila: ServicioDeOrden) =>
                                        puedeEditarLineas ? (
                                            <Button icon="pi pi-trash" text severity="danger" size="small" loading={guardandoLinea} onClick={() => confirmarQuitarLinea('servicio', fila.id)} />
                                        ) : null
                                    }
                                />
                            </DataTable>
                        )}

                        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                            <h6 className="m-0">Repuestos</h6>
                            {/* §2.d del #68: agregar la línea **no descuenta**. Consumir es el #70. */}
                            <small className="text-500">{AVISO_NO_DESCUENTA_INVENTARIO}</small>
                            {/*
                              * #70: el botón sólo aparece con líneas pendientes. Un botón que no hace
                              * nada —porque todo está consumido— es peor que no tenerlo: parece que la
                              * acción falló.
                              */}
                            {!soloLectura && pendientes.length > 0 && (
                                <Button label="Consumir repuestos" icon="pi pi-box" size="small" onClick={confirmarConsumo} loading={consumiendo} />
                            )}
                        </div>

                        {puedeEditarLineas && (
                            <div className="flex flex-column sm:flex-row gap-2">
                                <Dropdown
                                    value={productoElegido}
                                    options={catalogo.productos}
                                    optionLabel="nombre"
                                    optionValue="productoId"
                                    /* Criterio 2: la existencia **a la vista antes** de escribir la cantidad. */
                                    itemTemplate={(item: OpcionDeProductoDeOrden) => (
                                        <div className="flex flex-column">
                                            <span>{item.nombre}</span>
                                            <small className="text-500">
                                                {enColones(item.precio)} · existencia {item.existencia ?? 0}
                                            </small>
                                        </div>
                                    )}
                                    onChange={(evento) => setProductoElegido(evento.value ?? null)}
                                    placeholder="Repuesto del catálogo"
                                    className="w-full"
                                    filter
                                />
                                <InputNumber
                                    value={cantidadRepuesto}
                                    onValueChange={(evento) => setCantidadRepuesto(evento.value ?? null)}
                                    min={0.01}
                                    maxFractionDigits={2}
                                    showButtons
                                    placeholder="Cantidad"
                                    inputClassName="w-6rem"
                                />
                                <Button label="Agregar" icon="pi pi-plus" onClick={() => agregarLinea('repuesto')} loading={guardandoLinea} disabled={!productoElegido} />
                            </div>
                        )}

                        {detalleDe.repuestos.length === 0 ? (
                            <span className="text-500">{SIN_REPUESTOS}</span>
                        ) : (
                            <DataTable value={detalleDe.repuestos} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Repuesto" />
                                <Column field="cantidad" header="Cantidad" />
                                {/*
                                  * Criterio 2 del #68: la existencia sumada entre bodegas. Criterio 4 y 5
                                  * del #70: se actualiza con la respuesta del consumo **sin recargar**, y
                                  * la marca de mínimo se muestra —hoy no se persiste (§2.d)—.
                                  */}
                                <Column
                                    header="Existencia"
                                    body={(fila: RepuestoDeOrden) => (
                                        <div className="flex align-items-center gap-2">
                                            <span>{fila.existencia ?? '—'}</span>
                                            {fila.bajoMinimo && <Tag value={`mín. ${fila.existenciaMinima ?? 0}`} severity="warning" />}
                                        </div>
                                    )}
                                />
                                <Column header="Precio" body={(fila: RepuestoDeOrden) => enColones(fila.precioUnitario)} />
                                <Column header="Importe" body={(fila: RepuestoDeOrden) => enColones((fila.cantidad ?? 0) * (fila.precioUnitario ?? 0))} />
                                {/* §2.e del #70: la marca de consumido se **deriva** de los movimientos, no de una columna. */}
                                <Column
                                    header="Inventario"
                                    body={(fila: RepuestoDeOrden) => (fila.consumido ? <Tag value={ETIQUETA_CONSUMIDO} severity="success" /> : <Tag value="Pendiente" />)}
                                />
                                <Column
                                    header=""
                                    headerStyle={{ width: '6rem' }}
                                    body={(fila: RepuestoDeOrden) =>
                                        puedeEditarLineas ? (
                                            <Button icon="pi pi-trash" text severity="danger" size="small" loading={guardandoLinea} onClick={() => confirmarQuitarLinea('repuesto', fila.id)} />
                                        ) : null
                                    }
                                />
                            </DataTable>
                        )}

                        {/*
                          * Criterio 5 del #68: el total. **Calculado por el servidor** con la misma
                          * fórmula que el historial del cliente (#43) y del vehículo (#47), para que las
                          * tres pantallas no muestren tres números.
                          *
                          * La mano de obra va aparte porque el #43 no la suma: consolidarla acá sola
                          * haría que este total no cuadrara con los otros dos.
                          */}
                        <div className="flex flex-column align-items-end gap-1">
                            <span className="text-xl font-medium">Total del trabajo: {enColones(detalleDe.total)}</span>
                            {Number(detalleDe.totalManoObra ?? 0) > 0 && <small className="text-500">Mano de obra registrada: {enColones(detalleDe.totalManoObra)}</small>}
                        </div>

                        <Divider />

                        {/* --- Mecánicos de la orden (#67) --- */}
                        <h6 className="m-0">Mecánicos</h6>

                        {/*
                          * Criterio 4 del #67: en `Finalizada`, `Facturada`, `Entregada` o `Cancelada`
                          * la asignación se muestra pero no se toca. Se dice **por qué** el control no
                          * está, en vez de dejar botones que van a rebotar con un 409.
                          */}
                        {!puedeCambiarAsignaciones && !soloLectura && <Message severity="info" className="w-full" text={MENSAJE_ORDEN_NO_ASIGNABLE} />}

                        {puedeCambiarAsignaciones && (
                            <div className="flex flex-column sm:flex-row gap-2">
                                <MultiSelect
                                    value={seleccionados}
                                    /* El desplegable no ofrece a los que ya están: asignar dos veces no haría nada. */
                                    options={asignables.filter((item) => !item.asignado)}
                                    optionLabel="nombre"
                                    optionValue="empleadoId"
                                    itemTemplate={(item: MecanicoAsignable) => (
                                        <div className="flex flex-column">
                                            <span>{item.nombre}</span>
                                            {item.puesto && <small className="text-500">{item.puesto}</small>}
                                        </div>
                                    )}
                                    onChange={(evento) => setSeleccionados((evento.value as number[]) ?? [])}
                                    placeholder="Seleccione los mecánicos"
                                    display="chip"
                                    filter
                                    className="w-full"
                                />
                                <Button label="Asignar" icon="pi pi-user-plus" onClick={asignarMecanicos} loading={asignando} disabled={seleccionados.length === 0} />
                            </div>
                        )}

                        {asignadosVigentes.length === 0 ? (
                            <span className="text-500">{SIN_MECANICOS}</span>
                        ) : (
                            <DataTable value={asignadosVigentes} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Mecánico" />
                                <Column field="puesto" header="Puesto" body={(fila: MecanicoDeOrden) => fila.puesto ?? '—'} />
                                {/* Las horas las llena el #69; acá se muestran porque deciden si el retiro pide confirmación. */}
                                <Column field="horasTrabajadas" header="Horas" body={(fila: MecanicoDeOrden) => fila.horasTrabajadas ?? '—'} />
                                <Column
                                    header=""
                                    headerStyle={{ width: '8rem' }}
                                    body={(fila: MecanicoDeOrden) =>
                                        puedeCambiarAsignaciones ? (
                                            <Button label="Quitar" icon="pi pi-user-minus" size="small" text severity="danger" loading={asignando} onClick={() => confirmarRetiro(fila)} />
                                        ) : null
                                    }
                                />
                            </DataTable>
                        )}

                        {/*
                          * §2.c del #67: las asignaciones retiradas **con horas** siguen acá porque su
                          * costo es de la orden y el #69 lo suma. Esconderlas haría que el total no
                          * cuadrara con lo que la pantalla muestra.
                          */}
                        {retirados.length > 0 && (
                            <DataTable value={retirados} dataKey="id" responsiveLayout="scroll" className="opacity-70">
                                <Column field="nombre" header="Retirado" />
                                <Column field="horasTrabajadas" header="Horas trabajadas" body={(fila: MecanicoDeOrden) => fila.horasTrabajadas ?? '—'} />
                                <Column header="" body={() => <Tag value={ESTADO_ACTIVIDAD_RETIRADO} severity="warning" />} />
                            </DataTable>
                        )}

                        <Divider />

                        {/* --- Mecánicos y su actividad (#67 asigna, #69 registra) --- */}
                        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                            <h6 className="m-0">Mecánicos y actividad</h6>
                            {/* §2.a del #69: volver a registrar **corrige**, no agrega una jornada. */}
                            <small className="text-500">{AVISO_UNA_ACTIVIDAD_POR_MECANICO}</small>
                        </div>

                        {detalleDe.mecanicos.length === 0 ? (
                            <span className="text-500">{SIN_MECANICOS}</span>
                        ) : (
                            <DataTable value={detalleDe.mecanicos} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Mecánico" />
                                <Column header="Actividad" body={(fila: MecanicoDeOrden) => fila.actividad ?? <span className="text-500">{SIN_ACTIVIDAD}</span>} />
                                <Column header="Horas" body={(fila: MecanicoDeOrden) => fila.horasTrabajadas ?? '—'} />
                                <Column header="Costo por hora" body={(fila: MecanicoDeOrden) => enColones(fila.costoHora)} />
                                {/* Criterio 4: el costo que entra en el total, línea por línea. */}
                                <Column header="Mano de obra" body={(fila: MecanicoDeOrden) => enColones(costoDeManoObra(fila))} />
                                <Column header="Estado" body={(fila: MecanicoDeOrden) => (fila.estadoActividad ? <Tag value={fila.estadoActividad} /> : '—')} />
                                <Column
                                    header=""
                                    headerStyle={{ width: '10rem' }}
                                    body={(fila: MecanicoDeOrden) =>
                                        soloLectura ? null : (
                                            <Button
                                                label={fila.actividad ? 'Corregir' : 'Registrar'}
                                                icon="pi pi-clock"
                                                size="small"
                                                outlined
                                                onClick={() => abrirActividad(fila)}
                                            />
                                        )
                                    }
                                />
                            </DataTable>
                        )}


                        {/*
                          * Criterio 4 del #69: el total **incluye la mano de obra**, y el mismo número
                          * sale en el historial del cliente (#43) y del vehículo (#47). El desglose está
                          * al lado porque un total que sube sin explicación es un total que nadie cree.
                          */}
                        <div className="flex flex-column align-items-end gap-1">
                            <span className="text-xl font-medium">Total del trabajo: {enColones(detalleDe.total)}</span>
                            {Number(detalleDe.totalManoObra ?? 0) > 0 && <small className="text-500">Incluye mano de obra: {enColones(detalleDe.totalManoObra)}</small>}
                        </div>

                        <Divider />

                        {/*
                          * Criterio 4 del #71: el historial con **estado anterior y nuevo**. El anterior
                          * lo deriva la API con `LAG` —la tabla guarda uno solo por fila—, así que la
                          * pantalla sólo lo muestra.
                          *
                          * §11.1: `Timeline` **reserva la mitad del ancho** para el contenido «opuesto»
                          * aunque no se use, y por eso el detalle de cada evento va en una sola columna.
                          */}

            {/* --- Actividad y horas (#69, criterio 1) --- */}
            <Dialog
                header={`Actividad de ${actividadDe?.nombre ?? ''}`}
                visible={Boolean(actividadDe)}
                style={{ width: '40rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrarActividad}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarActividad} disabled={registrandoActividad} />
                        <Button label="Guardar" icon="pi pi-check" onClick={guardarActividad} loading={registrandoActividad} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12">
                        <label htmlFor="actividad">Actividad realizada *</label>
                        {/* `maxLength` = el largo real de la columna (`varchar(200)`), no un número redondo. */}
                        <InputTextarea
                            id="actividad"
                            value={actividadRealizada}
                            onChange={(evento) => setActividadRealizada(evento.target.value)}
                            rows={2}
                            maxLength={200}
                            className="w-full"
                            autoResize
                        />
                        {erroresActividad.actividadRealizada && <small className="p-error block mt-1">{erroresActividad.actividadRealizada}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="inicio">Inicio</label>
                        <Calendar inputId="inicio" value={fechaInicio} onChange={(evento) => setFechaInicio((evento.value as Date) ?? null)} showTime showIcon dateFormat="dd/mm/yy" className="w-full" />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="fin">Finalización</label>
                        {/* Opcional a propósito: una actividad empezada y sin cerrar es un caso normal. */}
                        <Calendar inputId="fin" value={fechaFin} onChange={(evento) => setFechaFin((evento.value as Date) ?? null)} showTime showIcon dateFormat="dd/mm/yy" className="w-full" />
                        {erroresActividad.fechaFin && <small className="p-error block mt-1">{erroresActividad.fechaFin}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="horas">Horas a agregar *</label>
                        {/*
                          * §11.1 de la guía: `InputNumber` **confirma al perder el foco**. Con
                          * `onValueChange` el estado sigue al valor, así que guardar con el campo
                          * enfocado manda lo que el usuario ve y no lo anterior.
                          */}
                        <InputNumber inputId="horas" value={horasTrabajadas} onValueChange={(evento) => setHorasTrabajadas(evento.value ?? null)} min={0.01} maxFractionDigits={2} className="w-full" />
                        {/* Las horas **suman** a las ya registradas: acá va la jornada de hoy, no el total. */}
                        <small className="text-500 block mt-1">{avisoDeHorasAcumuladas(actividadDe?.horasTrabajadas ?? null)}</small>
                        {erroresActividad.horasTrabajadas && <small className="p-error block mt-1">{erroresActividad.horasTrabajadas}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="costo">Costo por hora</label>
                        <InputNumber inputId="costo" value={costoHora} onValueChange={(evento) => setCostoHora(evento.value ?? null)} min={0} mode="currency" currency="CRC" locale="es-CR" className="w-full" />
                        {/* No hay tarifa de referencia en `Empleados`: se escribe a mano. */}
                        <small className="text-500 block mt-1">{AVISO_COSTO_HORA_MANUAL}</small>
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="estadoActividad">Estado de la actividad</label>
                        {/* §2.d: la columna es `varchar(20)` sin CHECK; la lista la sostiene el código. */}
                        <Dropdown
                            inputId="estadoActividad"
                            value={estadoActividad}
                            options={ESTADOS_DE_ACTIVIDAD}
                            optionLabel="etiqueta"
                            optionValue="valor"
                            onChange={(evento) => setEstadoActividad(evento.value ?? null)}
                            placeholder="Sin definir"
                            showClear
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="obsActividad">Observaciones</label>
                        <InputTextarea
                            id="obsActividad"
                            value={observacionesActividad}
                            onChange={(evento) => setObservacionesActividad(evento.target.value)}
                            rows={2}
                            maxLength={300}
                            className="w-full"
                            autoResize
                        />
                    </div>
                </div>
            </Dialog>

            {/* --- Cambio de estado (#71, criterios 1, 2 y 5) --- */}
            <Dialog
                header="Cambiar estado de la orden"
                visible={cambioVisible}
                style={{ width: '32rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrarCambio}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarCambio} disabled={cambiandoEstado} />
                        <Button label="Continuar" icon="pi pi-check" onClick={guardarCambioDeEstado} loading={cambiandoEstado} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="col-12">
                        {/* §2.e: se dice **por qué** faltan dos estados en el desplegable. */}
                        <Message severity="info" className="w-full" text={AVISO_ESTADOS_CON_ACCION_PROPIA} />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="destino">Nuevo estado *</label>
                        {/*
                          * Sólo los destinos alcanzables desde el estado actual, con **el id del
                          * servidor**. Ofrecer los diez daría un 409 por cada transición imposible.
                          */}
                        <Dropdown
                            inputId="destino"
                            value={estadoDestino}
                            options={destinosPosibles}
                            optionLabel="nombre"
                            optionValue="estadoOrdenId"
                            onChange={(evento) => setEstadoDestino(evento.value ?? null)}
                            placeholder="Seleccione el estado"
                            className="w-full"
                        />
                        {erroresEstado.estadoDestino && <small className="p-error block mt-1">{erroresEstado.estadoDestino}</small>}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="obsEstado">Observación *</label>
                        {/* `maxLength` = el largo real de la columna. Un DTO más ancho daría un 500. */}
                        <InputTextarea
                            id="obsEstado"
                            value={observacionEstado}
                            onChange={(evento) => setObservacionEstado(evento.target.value)}
                            rows={3}
                            maxLength={LARGO_OBSERVACION_ESTADO}
                            className="w-full"
                            autoResize
                        />
                        {erroresEstado.observaciones && <small className="p-error block mt-1">{erroresEstado.observaciones}</small>}
                    </div>
                </div>
            </Dialog>

                        {/* --- Entrega del vehículo (#76) --- */}
                        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                            <h6 className="m-0">Entrega</h6>
                            {/*
                              * El botón sólo con `ordenes/cerrar` y **sólo si no hay entrega**: una
                              * segunda entrega de la misma orden se rechaza (§2.e), así que ofrecerla
                              * sería ofrecer un 409.
                              */}
                            {puedeEntregar && !entrega && (
                                <div className="flex flex-wrap gap-2">
                                    {/*
                                      * Con pendientes, la entrega normal va a rebotar con el 409 del
                                      * criterio 1 del #77, así que el botón se deshabilita y **se dice
                                      * por qué** en vez de dejar que el usuario descubra el rechazo.
                                      */}
                                    <Button
                                        label="Registrar entrega"
                                        icon="pi pi-flag"
                                        size="small"
                                        onClick={() => abrirEntrega(false)}
                                        disabled={pendientesDeEntrega.length > 0}
                                        tooltip={pendientesDeEntrega.length > 0 ? MENSAJE_TIENE_PENDIENTES : undefined}
                                    />
                                    {/* Criterio 2 del #77: la acción **sólo con su clave** y sólo si hay algo que autorizar. */}
                                    {puedeAutorizarEntrega && pendientesDeEntrega.length > 0 && (
                                        <Button label={ACCION_AUTORIZAR} icon="pi pi-shield" size="small" severity="warning" onClick={() => abrirEntrega(true)} />
                                    )}
                                </div>
                            )}
                        </div>

                        {/*
                          * #77, criterio 1: **qué está pendiente**, no sólo que hay pendientesDeEntrega. El
                          * criterio pide un literal fijo, pero quien va a firmar la excepción tiene que
                          * ver qué firma.
                          */}
                        {!entrega && pendientesDeEntrega.length > 0 && (
                            <Message
                                severity="warn"
                                className="w-full"
                                content={
                                    <div className="flex flex-column gap-1">
                                        <span>{MENSAJE_TIENE_PENDIENTES}</span>
                                        <ul className="m-0 pl-4">
                                            {pendientesDeEntrega.map((pendiente) => (
                                                <li key={`${pendiente.clave}-${pendiente.detalle}`}>
                                                    {pendiente.detalle}
                                                    {/* Criterio 4 del #77: la factura con saldo se destaca. */}
                                                    {esPendienteDeFactura(pendiente) && <Tag className="ml-2" value="Pago pendiente" severity="danger" />}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                }
                            />
                        )}

                        {entrega ? (
                            <div className="grid">
                                <div className="col-12 md:col-6">
                                    <small className="text-500 block">Entregado a</small>
                                    {entrega.personaRecibe ?? '—'}
                                </div>
                                <div className="col-12 md:col-6">
                                    <small className="text-500 block">Fecha y hora</small>
                                    {enFechaHora(entrega.fechaHoraEntrega)}
                                </div>
                                <div className="col-12 md:col-6">
                                    <small className="text-500 block">Kilometraje de salida</small>
                                    {entrega.kilometrajeSalida ?? '—'}
                                </div>
                                <div className="col-12 md:col-6">
                                    <small className="text-500 block">Estado de pago</small>
                                    {entrega.estadoPago ?? '—'}
                                </div>
                                {entrega.recomendaciones && (
                                    <div className="col-12">
                                        <small className="text-500 block">Recomendaciones</small>
                                        {entrega.recomendaciones}
                                    </div>
                                )}
                                {entrega.proximaFechaServicio && (
                                    <div className="col-12 md:col-6">
                                        <small className="text-500 block">Próximo servicio sugerido</small>
                                        {enFecha(entrega.proximaFechaServicio)}
                                    </div>
                                )}
                                {entrega.observaciones && (
                                    <div className="col-12">
                                        <small className="text-500 block">Observaciones finales</small>
                                        {entrega.observaciones}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <span className="text-500">{SIN_ENTREGA}</span>
                        )}


                        <Divider />

                        {/* Criterio 4: el historial, que acá **sí** tiene tabla propia. */}
                        <h6 className="m-0">Historial de estados</h6>
                        {detalleDe.historial.length === 0 ? (
                            <span className="text-500">{SIN_HISTORIAL}</span>
                        ) : (
                            <Timeline
                                value={detalleDe.historial}
                                content={(evento) => (
                                    <div className="flex flex-column">
                                        <span className="font-medium">{evento.estado}</span>
                                        <small className="text-500">
                                            {enFechaHora(evento.fechaHora)}
                                            {evento.usuarioNombre ? ` · ${evento.usuarioNombre}` : ''}
                                        </small>
                                        {evento.observaciones && <small>{evento.observaciones}</small>}
                                    </div>
                                )}
                            />
                        )}
                    </div>
                )}
            </Dialog>

            {/* --- El registro de la entrega (#76, criterios 1 a 5) --- */}
            <Dialog
                header={`${modoAutorizacion ? ACCION_AUTORIZAR : 'Entrega'} · ${detalleDe?.codigo ?? ''}`}
                visible={entregaVisible}
                style={{ width: '45rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setEntregaVisible(false)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setEntregaVisible(false)} disabled={registrandoEntrega} />
                        <Button label={modoAutorizacion ? 'Autorizar y entregar' : 'Registrar entrega'} icon="pi pi-check" onClick={guardarEntrega} loading={registrandoEntrega} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    {/*
                      * §2.d: la garantía **se muestra y no se registra**. El criterio 1 la pide entre los
                      * once datos; su alta es otro módulo, y crearla acá dejaría dos caminos al mismo
                      * registro.
                      */}
                    <div className="col-12">
                        <Message
                            severity="info"
                            className="w-full justify-content-start"
                            content={
                                <div className="flex flex-wrap align-items-center gap-3">
                                    <span>{avisoDeGarantia(contextoEntrega?.plazoGarantiaDias ?? null)}</span>
                                    {/*
                                      * §2.d del #114 — la decisión que quedó pendiente del #76: la entrega
                                      * **ofrece** registrar la garantía con la orden ya elegida, y sigue sin
                                      * crearla acá. Un solo camino al registro.
                                      */}
                                    {detalleDe && (
                                        <Button
                                            label={ETIQUETA_REGISTRAR_GARANTIA}
                                            icon="pi pi-verified"
                                            size="small"
                                            outlined
                                            onClick={() => window.open(rutaDeGarantiaDeLaOrden(detalleDe.id), '_blank')}
                                        />
                                    )}
                                </div>
                            }
                        />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="kmSalida">Kilometraje de salida *</label>
                        {/*
                          * `min` es el de ingreso: la validación dura del criterio 2 se anticipa en el
                          * campo en vez de esperar el rechazo. §11.1: `onValueChange` y no `onChange`,
                          * porque `InputNumber` confirma al perder el foco.
                          */}
                        <InputNumber
                            inputId="kmSalida"
                            value={kilometrajeSalida}
                            onValueChange={(evento) => setKilometrajeSalida(evento.value ?? null)}
                            min={contextoEntrega?.kilometrajeIngreso ?? 0}
                            useGrouping={false}
                            className="w-full"
                        />
                        {contextoEntrega?.kilometrajeIngreso !== null && contextoEntrega?.kilometrajeIngreso !== undefined && (
                            <small className="text-500 block mt-1">
                                Ingresó con {contextoEntrega.kilometrajeIngreso} km
                                {contextoEntrega.origenKilometraje === 'vehiculo' ? ' (último dato del vehículo)' : ' (recepción de esta orden)'}
                            </small>
                        )}
                        {erroresEntrega.kilometrajeSalida && <small className="p-error block mt-1">{erroresEntrega.kilometrajeSalida}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="recibe">Persona que recibe *</label>
                        <InputText id="recibe" value={personaRecibe} onChange={(evento) => setPersonaRecibe(evento.target.value)} maxLength={150} className="w-full" />
                        {erroresEntrega.personaRecibe && <small className="p-error block mt-1">{erroresEntrega.personaRecibe}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="estadoPago">Estado de pago *</label>
                        {/* Del catálogo del servidor: los ids no se inventan en el front (§11.5). */}
                        <Dropdown
                            inputId="estadoPago"
                            value={estadoPagoId}
                            options={contextoEntrega?.estadosPago ?? []}
                            optionLabel="nombre"
                            optionValue="estadoPagoId"
                            onChange={(evento) => setEstadoPagoId(evento.value ?? null)}
                            placeholder="Estado de pago"
                            className="w-full"
                        />
                        {erroresEntrega.estadoPagoId && <small className="p-error block mt-1">{erroresEntrega.estadoPagoId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="proximoServicio">Próximo servicio sugerido</label>
                        <Calendar
                            inputId="proximoServicio"
                            value={proximaFechaServicio}
                            onChange={(evento) => setProximaFechaServicio((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            showIcon
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="recomendaciones">Recomendaciones de mantenimiento</label>
                        <InputTextarea
                            id="recomendaciones"
                            value={recomendaciones}
                            onChange={(evento) => setRecomendaciones(evento.target.value)}
                            rows={2}
                            maxLength={300}
                            className="w-full"
                            autoResize
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="obsEntrega">Observaciones finales</label>
                        <InputTextarea
                            id="obsEntrega"
                            value={observacionesEntrega}
                            onChange={(evento) => setObservacionesEntrega(evento.target.value)}
                            rows={2}
                            maxLength={300}
                            className="w-full"
                            autoResize
                        />
                    </div>

                    {/* #77: en modo autorización, la lista de pendientes y el motivo. */}
                    {modoAutorizacion && (
                        <>
                            <div className="col-12">
                                <Message
                                    severity="warn"
                                    className="w-full"
                                    content={
                                        <div className="flex flex-column gap-1">
                                            <span>{MENSAJE_TIENE_PENDIENTES}</span>
                                            <ul className="m-0 pl-4">
                                                {pendientesDeEntrega.map((pendiente) => (
                                                    <li key={`autorizar-${pendiente.clave}-${pendiente.detalle}`}>{pendiente.detalle}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    }
                                />
                            </div>

                            <div className="field col-12">
                                <label htmlFor="motivo">Motivo de la autorización *</label>
                                <InputTextarea
                                    id="motivo"
                                    value={motivoAutorizacion}
                                    onChange={(evento) => setMotivoAutorizacion(evento.target.value)}
                                    rows={2}
                                    maxLength={300}
                                    className="w-full"
                                    autoResize
                                />
                                {/* §2.c: **no hay columna**; el motivo vive en la bitácora y en el historial. */}
                                <small className="text-500 block mt-1">{AVISO_AUTORIZACION_EN_BITACORA}</small>
                                {erroresEntrega.motivo && <small className="p-error block mt-1">{erroresEntrega.motivo}</small>}
                            </div>
                        </>
                    )}

                    {/* Criterio 3: las dos confirmaciones, **sin las cuales no se guarda**. */}
                    <div className="field col-12 flex flex-column gap-2">
                        <div className="flex align-items-center gap-2">
                            <Checkbox inputId="trabajos" checked={trabajosConfirmados} onChange={(evento) => setTrabajosConfirmados(Boolean(evento.checked))} />
                            <label htmlFor="trabajos" className="m-0">
                                {ETIQUETA_TRABAJOS_CONFIRMADOS} *
                            </label>
                        </div>
                        <div className="flex align-items-center gap-2">
                            <Checkbox inputId="aceptacion" checked={aceptacionCliente} onChange={(evento) => setAceptacionCliente(Boolean(evento.checked))} />
                            <label htmlFor="aceptacion" className="m-0">
                                {ETIQUETA_ACEPTACION_CLIENTE} *
                            </label>
                        </div>
                        {/* §2.a: la confirmación de trabajos **no tiene columna**; se dice. */}
                        <small className="text-500">{AVISO_CONFIRMACION_SIN_REGISTRO}</small>
                        {erroresEntrega.confirmaciones && <small className="p-error block">{erroresEntrega.confirmaciones}</small>}
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default OrdenesPage;
