'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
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
import { Cotizacion, MecanicoDeOrden, OrdenDeTrabajo } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_COSTO_HORA_MANUAL,
    AVISO_COTIZACION_OBLIGATORIA,
    AVISO_UNA_ACTIVIDAD_POR_MECANICO,
    ESTADOS_DE_ACTIVIDAD,
    ESTADOS_DE_ORDEN,
    MENSAJE_ACTIVIDAD_FALLIDA,
    MENSAJE_ACTIVIDAD_REGISTRADA,
    MENSAJE_FECHAS_INVERTIDAS,
    MENSAJE_HORAS_INVALIDAS,
    SIN_ACTIVIDAD,
    SIN_MECANICOS,
    costoDeManoObra,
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
import { ErrorDeNegocio, ErrorHttp, cotizacionesService, ordenesService } from '../../../services';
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

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('ordenes');
    const soloLectura = !permisos.tiene('ordenes/registrar');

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
        setHorasTrabajadas(mecanico.horasTrabajadas);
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
                        <label htmlFor="horas">Horas trabajadas *</label>
                        {/*
                          * §11.1 de la guía: `InputNumber` **confirma al perder el foco**. Con
                          * `onValueChange` el estado sigue al valor, así que guardar con el campo
                          * enfocado manda lo que el usuario ve y no lo anterior.
                          */}
                        <InputNumber inputId="horas" value={horasTrabajadas} onValueChange={(evento) => setHorasTrabajadas(evento.value ?? null)} min={0.01} maxFractionDigits={2} className="w-full" />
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
        </div>
    );
};

export default OrdenesPage;
