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
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Timeline } from 'primereact/timeline';
import { Toast } from 'primereact/toast';
import { Cliente, Cotizacion, Empleado, OrdenDeTrabajo } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_COTIZACION_OBLIGATORIA,
    AVISO_SIN_EMPLEADO_VINCULADO,
    ETIQUETA_ATRASADA,
    ETIQUETA_MIS_ORDENES,
    ESTADOS_DE_ORDEN,
    LEYENDA_ATRASADA,
    MENSAJE_CARGA_ORDENES_FALLIDA,
    SIN_MECANICOS_ASIGNADOS,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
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
import { ErrorDeNegocio, ErrorHttp, clientesService, cotizacionesService, empleadosService, ordenesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSesion } from '../../../layout/context/sesioncontext';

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

    /* #72: los tres filtros que faltaban. Los días son del **taller**; la API traduce el borde a UTC. */
    const [clienteFiltrado, setClienteFiltrado] = useState<number | null>(null);
    const [mecanicoFiltrado, setMecanicoFiltrado] = useState<number | null>(null);
    const [rango, setRango] = useState<(Date | null)[] | null>(null);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [mecanicos, setMecanicos] = useState<Empleado[]>([]);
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

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('ordenes');
    const soloLectura = !permisos.tiene('ordenes/registrar');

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
            const lista = await ordenesService.listar({
                estadoOrdenId: estadoFiltrado ?? undefined,
                prioridad: prioridadFiltrada ?? undefined,
                clienteId: clienteFiltrado ?? undefined,
                empleadoId: mecanicoFiltrado ?? undefined,
                desde: soloFecha(rango?.[0]),
                hasta: soloFecha(rango?.[1])
            });
            setOrdenes(lista);
            setErrorDeCarga(null);
        } catch (excepcion) {
            /* Criterio 5: el literal del #72 y el botón `Reintentar` del banner. */
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_ORDENES_FALLIDA));
            setOrdenes([]);
        } finally {
            setCargando(false);
        }
    }, [estadoFiltrado, prioridadFiltrada, clienteFiltrado, mecanicoFiltrado, rango]);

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

    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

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
                        filters={filtros}
                        globalFilterFields={['codigo', 'clienteNombre', 'placa', 'codigoCotizacion', 'estado', 'prioridad']}
                        /*
                          * Criterio 3: el resaltado de la fila. Va junto con el tag de la columna de
                          * estado —el color solo no alcanza— y la clase se define en el tema, no con un
                          * estilo suelto.
                          */
                        rowClassName={(fila: OrdenDeTrabajo) => (fila.estaAtrasada ? 'surface-100' : '')}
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
                        <Column field="total" header="Total" body={(fila: OrdenDeTrabajo) => enColones(fila.total)} sortable />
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
        </div>
    );
};

export default OrdenesPage;
