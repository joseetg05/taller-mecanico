'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Divider } from 'primereact/divider';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Timeline } from 'primereact/timeline';
import { Toast } from 'primereact/toast';
import { ContextoDeEntrega, Cotizacion, EntregaDeVehiculo, OrdenDeTrabajo, PendienteDeOrden } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_COTIZACION_OBLIGATORIA,
    ESTADOS_DE_ORDEN,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_COTIZACIONES_APROBADAS,
    MENSAJE_SIN_ORDENES,
    PRIORIDADES,
    PRIORIDAD_POR_OMISION,
    SIN_HISTORIAL,
    SIN_REPUESTOS,
    SIN_SERVICIOS,
    lineaDeServicioParaOrden,
    severidadDeEstado,
    severidadDePrioridad
} from '../../../data/ordenes';
import { ErrorDeNegocio, ErrorHttp, cotizacionesService, entregasService, ordenesService } from '../../../services';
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
    avisoDeGarantia
} from '../../../data/entregas';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enFecha = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString('es-CR') : '—');
const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/** Las líneas aprobadas de una cotización, ya mapeadas a la forma que la orden guarda. */
const lineasAprobadasDe = (cotizacion: Cotizacion) => ({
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
const OrdenesPage = () => {
    const [ordenes, setOrdenes] = useState<OrdenDeTrabajo[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [estadoFiltrado, setEstadoFiltrado] = useState<number | null>(null);
    const [prioridadFiltrada, setPrioridadFiltrada] = useState<string | null>(null);
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /** Las cotizaciones que se pueden convertir: aprobadas —total o parcialmente— y sin orden. */
    const [aprobadas, setAprobadas] = useState<Cotizacion[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [cotizacionId, setCotizacionId] = useState<number | null>(null);
    const [fechaEstimadaEntrega, setFechaEstimadaEntrega] = useState<Date | null>(null);
    const [prioridad, setPrioridad] = useState<string>(PRIORIDAD_POR_OMISION);
    const [observaciones, setObservaciones] = useState('');
    const [errores, setErrores] = useState<{ cotizacionId?: string; fechaEstimadaEntrega?: string }>({});
    const [guardando, setGuardando] = useState(false);

    const [detalleDe, setDetalleDe] = useState<OrdenDeTrabajo | null>(null);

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
    /* #77: los pendientes de la orden abierta y el motivo de la excepción. */
    const [pendientes, setPendientes] = useState<PendienteDeOrden[]>([]);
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

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const lista = await ordenesService.listar({
                estadoOrdenId: estadoFiltrado ?? undefined,
                prioridad: prioridadFiltrada ?? undefined
            });
            setOrdenes(lista);
            setErrorDeCarga(null);
        } catch (excepcion) {
            setOrdenes([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, [estadoFiltrado, prioridadFiltrada]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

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

        if (!referencia || ordenes.length === 0 || abiertaPorUrl === referencia) {
            return;
        }

        const encontrada = ordenes.find((orden) => (ordenPedida ? String(orden.id) === ordenPedida : orden.codigo === codigoPedido));

        if (encontrada) {
            setDetalleDe(encontrada);
            setAbiertaPorUrl(referencia);
        }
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

    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_ORDENES;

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
                setPendientes(listaPendientes);
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [detalleDe, puedeEntregar]);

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

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Órdenes de trabajo</h5>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    <Dropdown
                        value={estadoFiltrado}
                        options={ESTADOS_DE_ORDEN}
                        optionLabel="nombre"
                        optionValue="id"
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
                    {!soloLectura && <Button label="Nueva orden" icon="pi pi-plus" onClick={() => setDialogoVisible(true)} />}
                </div>
            </div>
            <span className="text-500 text-sm">
                {ordenes.length} {ordenes.length === 1 ? 'orden' : 'órdenes'}
            </span>
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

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
                        filters={filtros}
                        globalFilterFields={['codigo', 'clienteNombre', 'placa', 'codigoCotizacion', 'estado', 'prioridad']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        selectionMode="single"
                        onSelectionChange={(evento) => setDetalleDe(evento.value as OrdenDeTrabajo)}
                        sortField="fechaApertura"
                        sortOrder={-1}
                    >
                        <Column field="codigo" header="Número" sortable />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column field="placa" header="Vehículo" body={(fila: OrdenDeTrabajo) => `${fila.placa}${fila.marca ? ` · ${fila.marca}` : ''}`} />
                        <Column field="fechaApertura" header="Apertura" body={(fila: OrdenDeTrabajo) => enFecha(fila.fechaApertura)} sortable />
                        <Column field="fechaEstimadaEntrega" header="Entrega estimada" body={(fila: OrdenDeTrabajo) => enFecha(fila.fechaEstimadaEntrega)} sortable />
                        <Column field="prioridad" header="Prioridad" body={(fila: OrdenDeTrabajo) => <Tag value={fila.prioridad} severity={severidadDePrioridad(fila.prioridad)} />} sortable />
                        <Column field="estado" header="Estado" body={(fila: OrdenDeTrabajo) => <Tag value={fila.estado ?? '—'} severity={severidadDeEstado(fila.estado)} />} sortable />
                        <Column field="codigoCotizacion" header="Cotización" body={(fila: OrdenDeTrabajo) => fila.codigoCotizacion ?? '—'} />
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
                            itemTemplate={(item: Cotizacion) => (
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
                        <div className="flex flex-wrap gap-2">
                            <Tag value={detalleDe.estado ?? '—'} severity={severidadDeEstado(detalleDe.estado)} />
                            <Tag value={detalleDe.prioridad} severity={severidadDePrioridad(detalleDe.prioridad)} />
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

                        <h6 className="m-0">Mano de obra</h6>
                        {detalleDe.servicios.length === 0 ? (
                            <span className="text-500">{SIN_SERVICIOS}</span>
                        ) : (
                            <DataTable value={detalleDe.servicios} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Servicio" />
                                <Column field="cantidad" header="Horas" />
                                <Column header="Precio por hora" body={(fila) => enColones(fila.precioUnitario)} />
                                <Column header="Importe" body={(fila) => enColones((fila.cantidad ?? 0) * (fila.precioUnitario ?? 0))} />
                            </DataTable>
                        )}

                        <h6 className="m-0">Repuestos</h6>
                        {detalleDe.repuestos.length === 0 ? (
                            <span className="text-500">{SIN_REPUESTOS}</span>
                        ) : (
                            <DataTable value={detalleDe.repuestos} dataKey="id" responsiveLayout="scroll">
                                <Column field="nombre" header="Repuesto" />
                                <Column field="cantidad" header="Cantidad" />
                                <Column header="Precio" body={(fila) => enColones(fila.precioUnitario)} />
                                <Column header="Importe" body={(fila) => enColones((fila.cantidad ?? 0) * (fila.precioUnitario ?? 0))} />
                            </DataTable>
                        )}

                        <Divider />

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
                                        disabled={pendientes.length > 0}
                                        tooltip={pendientes.length > 0 ? MENSAJE_TIENE_PENDIENTES : undefined}
                                    />
                                    {/* Criterio 2 del #77: la acción **sólo con su clave** y sólo si hay algo que autorizar. */}
                                    {puedeAutorizarEntrega && pendientes.length > 0 && (
                                        <Button label={ACCION_AUTORIZAR} icon="pi pi-shield" size="small" severity="warning" onClick={() => abrirEntrega(true)} />
                                    )}
                                </div>
                            )}
                        </div>

                        {/*
                          * #77, criterio 1: **qué está pendiente**, no sólo que hay pendientes. El
                          * criterio pide un literal fijo, pero quien va a firmar la excepción tiene que
                          * ver qué firma.
                          */}
                        {!entrega && pendientes.length > 0 && (
                            <Message
                                severity="warn"
                                className="w-full"
                                content={
                                    <div className="flex flex-column gap-1">
                                        <span>{MENSAJE_TIENE_PENDIENTES}</span>
                                        <ul className="m-0 pl-4">
                                            {pendientes.map((pendiente) => (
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
                        <Message severity="info" className="w-full" text={avisoDeGarantia(contextoEntrega?.plazoGarantiaDias ?? null)} />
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
                                                {pendientes.map((pendiente) => (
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
