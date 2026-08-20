'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CatalogosDeCitas, Cita, CitaNueva, Cliente, Vehiculo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    DURACION_MAXIMA,
    DURACION_POR_OMISION,
    ESTADO_INICIAL,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_CATALOGOS_FALLIDOS,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_CITAS,
    MENSAJE_SIN_COINCIDENCIAS,
    SIN_VEHICULOS_DEL_CLIENTE,
    severidadDeEstado
} from '../../../data/citas';
import { ErrorDeNegocio, ErrorHttp, citasService, clientesService, vehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

type Errores = Partial<Record<'clienteId' | 'vehiculoId' | 'servicioId' | 'empleadoAsignadoId' | 'fechaHora' | 'duracionEstimadaMin', string>>;

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const CATALOGOS_VACIOS: CatalogosDeCitas = { servicios: [], mecanicos: [], estados: [] };

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

const CitasPage = () => {
    const [citas, setCitas] = useState<Cita[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [catalogos, setCatalogos] = useState<CatalogosDeCitas>(CATALOGOS_VACIOS);
    const [clientes, setClientes] = useState<Cliente[]>([]);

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

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('citas');
    const soloLectura = !permisos.tiene('citas/registrar');

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setCitas(await citasService.listar());
        } catch (error) {
            setCitas([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * Los catálogos y los clientes, **en peticiones separadas**: piden permisos distintos
     * (`citas/consultar` y `clientes/consultar`), así que un 403 en uno no puede tumbar el otro.
     * Es la lección del #34.
     */
    useEffect(() => {
        if (permisos.cargando || soloLectura) {
            return;
        }

        citasService
            .listarCatalogos()
            .then(setCatalogos)
            .catch((error) => mostrarError(error, MENSAJE_CATALOGOS_FALLIDOS));

        clientesService
            .listar()
            .then(setClientes)
            .catch(() => setClientes([]));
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

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creada.codigo, life: 3000 });
            cerrarDialogo();
        } catch (error) {
            mostrarError(error, MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- render --- */

    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_CITAS;

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Citas</h5>
                {soloLectura && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
            </div>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>
                {!soloLectura && <Button label="Nueva" icon="pi pi-plus" onClick={abrirNuevo} />}
            </div>
        </div>
    );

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

                    <DataTable
                        value={citas}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['codigo', 'clienteNombre', 'placa', 'servicio', 'empleadoNombre', 'estado']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                    >
                        <Column field="codigo" header="Código" sortable style={{ width: '11rem' }} />
                        <Column field="fechaHora" header="Fecha y hora" sortable style={{ width: '13rem' }} body={(c: Cita) => enFechaHora(c.fechaHora)} />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column header="Vehículo" sortable sortField="placa" body={(c: Cita) => `${c.placa}${c.marca ? ` — ${c.marca} ${c.modelo ?? ''}`.trimEnd() : ''}`} />
                        <Column field="servicio" header="Servicio" sortable />
                        <Column field="empleadoNombre" header="Mecánico" sortable style={{ width: '11rem' }} />
                        <Column
                            field="duracionEstimadaMin"
                            header="Duración"
                            sortable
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
                    </DataTable>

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
                                    itemTemplate={(mecanico: { nombre: string; especialidad?: string | null }) => (
                                        <span>
                                            {mecanico.nombre}
                                            {mecanico.especialidad && <span className="text-500"> — {mecanico.especialidad}</span>}
                                        </span>
                                    )}
                                    className={classNames('w-full', { 'p-invalid': errores.empleadoAsignadoId })}
                                />
                                {error('empleadoAsignadoId')}
                            </div>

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
                </div>
            </div>
        </div>
    );
};

export default CitasPage;
