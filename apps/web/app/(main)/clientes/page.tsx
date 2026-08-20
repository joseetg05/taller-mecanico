'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Cliente, ClienteNuevo, TipoCliente } from '@/types';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CORREO_INVALIDO, MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import { MENSAJE_ALTA_EXITOSA, MENSAJE_ALTA_FALLIDA, TIPOS_DE_CLIENTE, etiquetaDeTipo } from '../../../data/clientes';
import { ErrorDeNegocio, ErrorHttp, clientesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

type Errores = Partial<Record<'tipoCliente' | 'identificacion' | 'nombre' | 'correo', string>>;

/**
 * El mismo `detalleDelFallo` que usan las pantallas de usuarios y roles (#32 a #37): los
 * mensajes que la API **redactó para el usuario** —un 4xx de negocio, como la
 * identificación repetida del criterio 3— se muestran tal cual; cualquier otra cosa —un
 * 5xx, una caída de red— es el literal de la operación, porque `'Internal server error'`
 * en un toast no le dice nada a nadie.
 *
 * El modo mock lanza `ErrorDeNegocio` sin código HTTP y con los mismos mensajes que la
 * API, así que se muestran igual.
 */
function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/** El mismo formato de correo que valida `@IsEmail` en la API, para avisar antes de pedir. */
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ClientesPage = () => {
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [tipoCliente, setTipoCliente] = useState<TipoCliente | null>(null);
    const [identificacion, setIdentificacion] = useState('');
    const [nombre, setNombre] = useState('');
    const [telefono, setTelefono] = useState('');
    const [correo, setCorreo] = useState('');
    const [direccion, setDireccion] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('clientes');
    const soloLectura = !permisos.tiene('clientes/registrar');

    const cargar = async () => {
        setCargando(true);

        try {
            setClientes(await clientesService.listar());
        } catch (error) {
            setClientes([]);
            mostrarError(error);
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setTipoCliente(null);
        setIdentificacion('');
        setNombre('');
        setTelefono('');
        setCorreo('');
        setDireccion('');
        setActivo(true);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setErrores({});
    };

    /**
     * Criterios 2 y 4. El literal de obligatorios es uno solo —el que pide el criterio—
     * y se muestra en cada campo que falta, así el usuario ve cuál es sin leer un resumen.
     */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!tipoCliente) {
            nuevos.tipoCliente = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!identificacion.trim()) {
            nuevos.identificacion = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!nombre.trim()) {
            nuevos.nombre = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        // El correo es opcional: sólo se valida el formato si el usuario escribió algo.
        if (correo.trim() && !CORREO.test(correo.trim())) {
            nuevos.correo = MENSAJE_CORREO_INVALIDO;
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    /**
     * Criterio 5. Si falla, el diálogo **sigue abierto con los datos**: descartar lo que
     * el usuario escribió por un fallo del servidor es hostil, y volver a tipearlo es el
     * costo real del error.
     */
    const guardar = async () => {
        if (!validar() || !tipoCliente) {
            return;
        }

        setGuardando(true);

        try {
            /*
             * El payload se arma campo por campo y no con `{...cliente}`: esparcir la
             * entidad arrastra el `id` y el `whitelist` del ValidationPipe responde
             * '400 property id should not exist' (trampa 3 del contexto).
             *
             * `fechaRegistro` tampoco viaja: la pone la base con su DEFAULT.
             */
            const datos: ClienteNuevo = {
                tipoCliente,
                identificacion: identificacion.trim(),
                nombre: nombre.trim(),
                telefono: telefono.trim() || null,
                correo: correo.trim() || null,
                direccion: direccion.trim() || null,
                activo
            };

            const creado = await clientesService.crear(datos);
            setClientes((previos) => [...previos, creado]);

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creado.nombre, life: 3000 });
            cerrarDialogo();
        } catch (error) {
            mostrarError(error, MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- render --- */

    const columnaTipo = (cliente: Cliente) => <Tag value={etiquetaDeTipo(cliente.tipoCliente)} severity={cliente.tipoCliente === 'Juridico' ? 'warning' : 'info'} />;

    const columnaOpcional = (valor: string | null) => (valor ? <span>{valor}</span> : <span className="text-500">—</span>);

    const columnaEstado = (cliente: Cliente) => <Tag value={cliente.activo ? 'Activo' : 'Inactivo'} severity={cliente.activo ? 'success' : 'danger'} />;

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Clientes</h5>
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

    /**
     * El buscador como entrada `global` de `filters` y **no** con la prop `globalFilter`.
     *
     * No es cosmético: con `globalFilter` a secas y sin `filters`, `DataTable` llama a
     * `getActiveFilters(undefined)` y la pantalla se cae con 'Cannot convert undefined or
     * null to object' en cuanto se escribe la primera letra. Pasó en `/usuarios` (lo
     * arregló la #34) y en `/roles` (la #37): las dos grillas salieron del mismo molde con
     * el mismo defecto. Esta nace bien.
     *
     * `useMemo` es obligatorio: `DataTable` tiene un efecto con `[props.filters]` como
     * dependencia, así que un objeto nuevo en cada render lo haría llamar a `setState` en
     * cada render.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label="Cancelar" severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    <DataTable
                        value={clientes}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['nombre', 'identificacion', 'telefono', 'correo']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage="No hay clientes cargados."
                        responsiveLayout="scroll"
                    >
                        <Column field="tipoCliente" header="Tipo" body={columnaTipo} sortable style={{ width: '8rem' }} />
                        <Column field="identificacion" header="Identificación" sortable style={{ width: '11rem' }} />
                        <Column field="nombre" header="Nombre o razón social" sortable />
                        <Column field="telefono" header="Teléfono" body={(cliente: Cliente) => columnaOpcional(cliente.telefono)} sortable style={{ width: '10rem' }} />
                        <Column field="correo" header="Correo" body={(cliente: Cliente) => columnaOpcional(cliente.correo)} sortable />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header="Nuevo cliente" footer={pieDelDialogo} modal style={{ width: '44rem' }} breakpoints={{ '960px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            {/*
                              * La etiqueta va acentuada y el valor no: el CHECK de la tabla
                              * sólo acepta 'Fisico' y 'Juridico'. Las dos mitades de esa
                              * traducción viven juntas en `data/clientes.ts`.
                              */}
                            <div className="field col-12 md:col-4">
                                <label htmlFor="tipoCliente">Tipo de cliente *</label>
                                <Dropdown
                                    inputId="tipoCliente"
                                    value={tipoCliente}
                                    options={TIPOS_DE_CLIENTE}
                                    optionLabel="etiqueta"
                                    optionValue="valor"
                                    placeholder="Seleccione"
                                    onChange={(e) => setTipoCliente(e.value as TipoCliente)}
                                    className={classNames('w-full', { 'p-invalid': errores.tipoCliente })}
                                />
                                {errores.tipoCliente && <small className="p-error block mt-1">{errores.tipoCliente}</small>}
                            </div>

                            <div className="field col-12 md:col-8">
                                <label htmlFor="identificacion">Identificación *</label>
                                <InputText
                                    id="identificacion"
                                    value={identificacion}
                                    maxLength={20}
                                    onChange={(e) => setIdentificacion(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errores.identificacion })}
                                    autoFocus
                                />
                                {errores.identificacion && <small className="p-error block mt-1">{errores.identificacion}</small>}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="nombre">Nombre o razón social *</label>
                                <InputText id="nombre" value={nombre} maxLength={150} onChange={(e) => setNombre(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.nombre })} />
                                {errores.nombre && <small className="p-error block mt-1">{errores.nombre}</small>}
                            </div>

                            <div className="field col-12 md:col-5">
                                <label htmlFor="telefono">Teléfono</label>
                                <InputText id="telefono" value={telefono} maxLength={20} onChange={(e) => setTelefono(e.target.value)} className="w-full" />
                            </div>

                            <div className="field col-12 md:col-7">
                                <label htmlFor="correo">Correo</label>
                                <InputText id="correo" value={correo} maxLength={100} onChange={(e) => setCorreo(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.correo })} />
                                {errores.correo && <small className="p-error block mt-1">{errores.correo}</small>}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="direccion">Dirección</label>
                                <InputText id="direccion" value={direccion} maxLength={200} onChange={(e) => setDireccion(e.target.value)} className="w-full" />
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

export default ClientesPage;
