'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CatalogosDeVehiculos, Cliente, Vehiculo, VehiculoNuevo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_CATALOGOS_FALLIDOS,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_VEHICULOS
} from '../../../data/vehiculos';
import { ErrorDeNegocio, ErrorHttp, clientesService, vehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

type Errores = Partial<Record<'clienteId' | 'placa' | 'marcaId' | 'modeloId' | 'tipoVehiculoId' | 'tipoCombustibleId' | 'categoriaVehiculoId', string>>;

/** El mismo `detalleDelFallo` de las otras pantallas (#32 a #43). */
function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const CATALOGOS_VACIOS: CatalogosDeVehiculos = { marcas: [], modelos: [], tipos: [], combustibles: [], categorias: [] };

const VehiculosPage = () => {
    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [catalogos, setCatalogos] = useState<CatalogosDeVehiculos>(CATALOGOS_VACIOS);
    const [clientes, setClientes] = useState<Cliente[]>([]);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [clienteId, setClienteId] = useState<number | null>(null);
    const [placa, setPlaca] = useState('');
    const [vin, setVin] = useState('');
    const [marcaId, setMarcaId] = useState<number | null>(null);
    const [modeloId, setModeloId] = useState<number | null>(null);
    const [anio, setAnio] = useState<number | null>(null);
    const [tipoVehiculoId, setTipoVehiculoId] = useState<number | null>(null);
    const [tipoCombustibleId, setTipoCombustibleId] = useState<number | null>(null);
    const [categoriaVehiculoId, setCategoriaVehiculoId] = useState<number | null>(null);
    const [color, setColor] = useState('');
    const [cilindraje, setCilindraje] = useState('');
    const [kilometrajeActual, setKilometrajeActual] = useState<number | null>(null);
    const [observaciones, setObservaciones] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('vehiculos');
    const soloLectura = !permisos.tiene('vehiculos/registrar');

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setVehiculos(await vehiculosService.listar());
        } catch (error) {
            setVehiculos([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    /**
     * Los catálogos del diálogo y los clientes, **en llamadas separadas** y no en un mismo
     * `Promise.all`: los clientes piden `clientes/consultar` y los catálogos
     * `vehiculos/consultar`, así que un 403 en uno no puede tumbar el otro. Es la lección
     * del #34, donde un `Promise.all` de catálogos dejaba la grilla vacía a quien le faltaba
     * un permiso.
     *
     * Sólo si el usuario puede registrar: en modo lectura el diálogo no se abre nunca y
     * pedirlos sería trabajo y dos 403 posibles al aire.
     */
    const cargarCatalogos = async () => {
        if (soloLectura) {
            return;
        }

        try {
            setCatalogos(await vehiculosService.listarCatalogos());
        } catch (error) {
            mostrarError(error, MENSAJE_CATALOGOS_FALLIDOS);
        }

        try {
            setClientes(await clientesService.listar());
        } catch {
            // Sin `clientes/consultar` el desplegable queda vacío y el diálogo lo dice.
            setClientes([]);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!permisos.cargando) {
            cargarCatalogos();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permisos.cargando, soloLectura]);

    /**
     * Criterio 2: **sólo los modelos de la marca elegida**. Sin marca, ninguno — mostrar los
     * 26 y dejar que el usuario elija uno de otra marca es lo que el criterio viene a
     * evitar, y el procedimiento además lo rechaza (`50405`).
     */
    const modelosDeLaMarca = useMemo(() => (marcaId ? catalogos.modelos.filter((modelo) => modelo.marcaId === marcaId) : []), [catalogos.modelos, marcaId]);

    /**
     * Sólo clientes **activos** (regla del #41, escrita en `CONTEXTO-DESARROLLO.md` §4). El
     * `∪ { el ya asignado }` es del #45: en el alta no hay asignado que preservar.
     */
    const clientesDisponibles = useMemo(() => clientes.filter((cliente) => cliente.activo), [clientes]);

    const abrirNuevo = () => {
        setClienteId(null);
        setPlaca('');
        setVin('');
        setMarcaId(null);
        setModeloId(null);
        setAnio(null);
        setTipoVehiculoId(null);
        setTipoCombustibleId(null);
        setCategoriaVehiculoId(null);
        setColor('');
        setCilindraje('');
        setKilometrajeActual(null);
        setObservaciones('');
        setActivo(true);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setErrores({});
    };

    /**
     * Cambiar de marca **limpia el modelo elegido**. Si no, queda seleccionado un modelo de
     * la marca anterior: el desplegable ya no lo muestra pero el estado lo sigue teniendo, y
     * guardar mandaría un par marca/modelo inconsistente que el procedimiento rechaza con
     * un mensaje que el usuario no puede explicar.
     */
    const elegirMarca = (id: number | null) => {
        setMarcaId(id);
        setModeloId(null);
    };

    /** Criterio 3: el literal único, en cada campo que falta. */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!clienteId) {
            nuevos.clienteId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!placa.trim()) {
            nuevos.placa = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!marcaId) {
            nuevos.marcaId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!modeloId) {
            nuevos.modeloId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /*
         * Tipo, combustible y categoría no los nombra el criterio 3, pero son NOT NULL en la
         * tabla: sin ellos el alta falla igual, y avisarlo acá es mejor que un 400 del
         * servidor sobre un campo que el formulario dejó pasar.
         */
        if (!tipoVehiculoId) {
            nuevos.tipoVehiculoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!tipoCombustibleId) {
            nuevos.tipoCombustibleId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!categoriaVehiculoId) {
            nuevos.categoriaVehiculoId = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    /** Criterio 5. Si falla, el diálogo **sigue abierto con los datos**. */
    const guardar = async () => {
        if (!validar() || !clienteId || !marcaId || !modeloId || !tipoVehiculoId || !tipoCombustibleId || !categoriaVehiculoId) {
            return;
        }

        setGuardando(true);

        try {
            /*
             * El payload se arma campo por campo y no con un spread: esparcir la entidad
             * arrastra el `id` y los nombres de los catálogos, y el `whitelist` del
             * ValidationPipe responde 400. `fechaIngresoRegistro` tampoco viaja: la pone la
             * base con su DEFAULT.
             */
            const datos: VehiculoNuevo = {
                clienteId,
                placa: placa.trim(),
                vin: vin.trim() || null,
                marcaId,
                modeloId,
                anio,
                tipoVehiculoId,
                tipoCombustibleId,
                categoriaVehiculoId,
                color: color.trim() || null,
                cilindraje: cilindraje.trim() || null,
                kilometrajeActual,
                observaciones: observaciones.trim() || null,
                activo
            };

            const creado = await vehiculosService.crear(datos);
            setVehiculos((previos) => [...previos, creado]);

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creado.placa, life: 3000 });
            cerrarDialogo();
        } catch (error) {
            mostrarError(error, MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- render --- */

    const columnaOpcional = (valor: string | number | null) => (valor === null || valor === undefined || valor === '' ? <span className="text-500">—</span> : <span>{valor}</span>);

    const columnaEstado = (vehiculo: Vehiculo) => <Tag value={vehiculo.activo ? 'Activo' : 'Inactivo'} severity={vehiculo.activo ? 'success' : 'danger'} />;

    /** El buscador por la entrada `global` de `filters` + `useMemo`, desde el primer día. */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    /** Los tres estados vacíos, con el criterio que estrenó el #42. */
    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_VEHICULOS;

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Vehículos</h5>
                {soloLectura && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
            </div>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>
                {!soloLectura && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevo} />}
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
                        value={vehiculos}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['placa', 'vin', 'clienteNombre', 'marca', 'modelo']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                    >
                        <Column field="placa" header="Placa" sortable style={{ width: '9rem' }} />
                        <Column field="clienteNombre" header="Cliente" sortable />
                        <Column field="marca" header="Marca" sortable style={{ width: '9rem' }} />
                        <Column field="modelo" header="Modelo" sortable style={{ width: '9rem' }} />
                        <Column field="anio" header="Año" sortable style={{ width: '6rem' }} body={(v: Vehiculo) => columnaOpcional(v.anio)} />
                        <Column field="tipoCombustible" header="Combustible" sortable style={{ width: '9rem' }} body={(v: Vehiculo) => columnaOpcional(v.tipoCombustible)} />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header="Nuevo vehículo" footer={pieDelDialogo} modal style={{ width: '52rem' }} breakpoints={{ '960px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            {/*
                              * Sólo clientes **activos** (regla del #41). Si el desplegable
                              * está vacío, es que falta `clientes/consultar`: se dice, en
                              * vez de dejar un campo que no se puede llenar sin explicación.
                              */}
                            <div className="field col-12 md:col-7">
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

                            <div className="field col-12 md:col-5">
                                <label htmlFor="placa">Placa *</label>
                                <InputText id="placa" value={placa} maxLength={20} onChange={(e) => setPlaca(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.placa })} autoFocus />
                                {error('placa')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="marcaId">Marca *</label>
                                <Dropdown
                                    inputId="marcaId"
                                    value={marcaId}
                                    options={catalogos.marcas}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    placeholder="Seleccione"
                                    onChange={(e) => elegirMarca(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.marcaId })}
                                />
                                {error('marcaId')}
                            </div>

                            {/*
                              * Criterio 2: los modelos se filtran por la marca elegida, y sin
                              * marca el desplegable está deshabilitado — ofrecer los 26 y
                              * dejar elegir uno de otra marca es lo que el criterio evita.
                              */}
                            <div className="field col-12 md:col-6">
                                <label htmlFor="modeloId">Modelo *</label>
                                <Dropdown
                                    inputId="modeloId"
                                    value={modeloId}
                                    options={modelosDeLaMarca}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    filter
                                    disabled={!marcaId}
                                    placeholder={marcaId ? 'Seleccione' : 'Elija una marca primero'}
                                    onChange={(e) => setModeloId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.modeloId })}
                                />
                                {error('modeloId')}
                            </div>

                            <div className="field col-12 md:col-8">
                                <label htmlFor="vin">VIN</label>
                                <InputText id="vin" value={vin} maxLength={50} onChange={(e) => setVin(e.target.value)} className="w-full" />
                                <small className="text-500">Opcional. Dos vehículos sin VIN no se consideran duplicados.</small>
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="anio">Año</label>
                                <InputNumber inputId="anio" value={anio} onValueChange={(e) => setAnio(e.value ?? null)} useGrouping={false} min={1900} max={new Date().getFullYear() + 1} className="w-full" />
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="tipoVehiculoId">Tipo de vehículo *</label>
                                <Dropdown
                                    inputId="tipoVehiculoId"
                                    value={tipoVehiculoId}
                                    options={catalogos.tipos}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setTipoVehiculoId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.tipoVehiculoId })}
                                />
                                {error('tipoVehiculoId')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="tipoCombustibleId">Combustible *</label>
                                <Dropdown
                                    inputId="tipoCombustibleId"
                                    value={tipoCombustibleId}
                                    options={catalogos.combustibles}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setTipoCombustibleId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.tipoCombustibleId })}
                                />
                                {error('tipoCombustibleId')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="categoriaVehiculoId">Categoría *</label>
                                <Dropdown
                                    inputId="categoriaVehiculoId"
                                    value={categoriaVehiculoId}
                                    options={catalogos.categorias}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setCategoriaVehiculoId(e.value as number)}
                                    className={classNames('w-full', { 'p-invalid': errores.categoriaVehiculoId })}
                                />
                                {error('categoriaVehiculoId')}
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="color">Color</label>
                                <InputText id="color" value={color} maxLength={30} onChange={(e) => setColor(e.target.value)} className="w-full" />
                            </div>

                            {/* Texto y no número: en la tabla es `varchar` ('1.8L', '2000cc'). */}
                            <div className="field col-12 md:col-4">
                                <label htmlFor="cilindraje">Cilindraje</label>
                                <InputText id="cilindraje" value={cilindraje} maxLength={20} onChange={(e) => setCilindraje(e.target.value)} className="w-full" placeholder="1.8L" />
                            </div>

                            <div className="field col-12 md:col-4">
                                <label htmlFor="kilometrajeActual">Kilometraje</label>
                                <InputNumber inputId="kilometrajeActual" value={kilometrajeActual} onValueChange={(e) => setKilometrajeActual(e.value ?? null)} min={0} className="w-full" />
                            </div>

                            <div className="field col-12">
                                <label htmlFor="observaciones">Observaciones</label>
                                <InputTextarea id="observaciones" value={observaciones} maxLength={500} rows={3} onChange={(e) => setObservaciones(e.target.value)} className="w-full" autoResize />
                            </div>

                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <InputSwitch checked={activo} onChange={(e) => setActivo(e.value as boolean)} />
                                    <span>{activo ? 'Activo' : 'Inactivo'}</span>
                                </div>
                            </div>
                        </div>
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default VehiculosPage;
