'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CategoriaServicio, CategoriaServicioNuevo, CambiosDeCategoriaServicio, Impuesto, Servicio, ServicioNuevo, CambiosDeServicio } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_CAMBIO_EN_BITACORA,
    AVISO_DOCUMENTOS_CONSERVAN_PRECIO,
    CONFIRMAR_CAMBIO_DE_PRECIO,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_PRECIO_ACTUALIZADO,
    MENSAJE_PRECIO_FALLIDO,
    MENSAJE_PRECIO_INVALIDO,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_SERVICIOS,
    detalleDelCambio
} from '../../../data/servicios';
import { ErrorDeNegocio, ErrorHttp, categoriasServiciosService, impuestosService, serviciosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/* ============================================================
   PESTAÑA: SERVICIOS
   ============================================================ */

interface FormularioServicio {
    codigoInterno: string;
    nombre: string;
    descripcion: string;
    categoriaServicioId: number | null;
    impuestoId: number | null;
    precioBase: number | null;
    estado: boolean;
}

const FORMULARIO_VACIO: FormularioServicio = {
    codigoInterno: '',
    nombre: '',
    descripcion: '',
    categoriaServicioId: null,
    impuestoId: null,
    precioBase: null,
    estado: true
};

/**
 * Catálogo de servicios (#78, #79, #81).
 *
 * El alta y la edición general son el **#78**. El cambio de tarifa es el **#79** y tiene su propio
 * diálogo y su propio permiso (`servicios/modificar-precio`), separado de `servicios/modificar`: por
 * eso el diálogo de edición general nunca incluye el precio.
 */
const ServiciosPanel = () => {
    const [servicios, setServicios] = useState<Servicio[]>([]);
    const [categorias, setCategorias] = useState<CategoriaServicio[]>([]);
    const [impuestos, setImpuestos] = useState<Impuesto[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [filtroCategoria, setFiltroCategoria] = useState<number | null>(null);
    const [filtroEstado, setFiltroEstado] = useState<boolean | null>(null);
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    /* --- Diálogo de precio (#79), sin tocar --- */
    const [editandoPrecio, setEditandoPrecio] = useState<Servicio | null>(null);
    const [precioNuevo, setPrecioNuevo] = useState<number | null>(null);
    const [errorDePrecio, setErrorDePrecio] = useState<string | null>(null);
    const [guardandoPrecio, setGuardandoPrecio] = useState(false);

    /* --- Diálogo de alta/edición general (#78) --- */
    const [dialogo, setDialogo] = useState(false);
    const [editando, setEditando] = useState<Servicio | null>(null);
    const [formulario, setFormulario] = useState<FormularioServicio>(FORMULARIO_VACIO);
    const [errores, setErrores] = useState<Partial<Record<keyof FormularioServicio, string>>>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('servicios');
    /*
     * Criterio 1: la acción **no se muestra** sin la clave. Esconder el botón es comodidad —la API
     * responde 403 igual—, pero ofrecer una acción que va a rebotar es peor que no ofrecerla.
     */
    const puedeModificarPrecio = permisos.tiene('servicios/modificar-precio');
    const puedeModificar = permisos.tiene('servicios/modificar');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const [listaServicios, listaCategorias, listaImpuestos] = await Promise.all([
                serviciosService.listar(),
                categoriasServiciosService.listar(),
                impuestosService.listar()
            ]);
            setServicios(listaServicios);
            setCategorias(listaCategorias);
            setImpuestos(listaImpuestos);
            setErrorDeCarga(null);
        } catch (excepcion) {
            setServicios([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /*
     * §11.1 de la guía: la búsqueda va con `filters` + entrada `global` en `useMemo`. Con `globalFilter`
     * a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    /* Criterio 3 del #81: filtros dedicados por categoría y por estado, resueltos en el cliente. */
    const serviciosFiltrados = useMemo(
        () =>
            servicios.filter((servicio) => {
                if (filtroCategoria !== null && servicio.categoriaId !== filtroCategoria) {
                    return false;
                }
                if (filtroEstado !== null && servicio.activo !== filtroEstado) {
                    return false;
                }
                return true;
            }),
        [servicios, filtroCategoria, filtroEstado]
    );

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_SERVICIOS;

    const opcionesCategoria = useMemo(() => categorias.map((cat) => ({ label: cat.nombre, value: cat.id })), [categorias]);
    const opcionesImpuesto = useMemo(() => impuestos.map((imp) => ({ label: `${imp.nombre} (${imp.porcentaje}%)`, value: imp.id })), [impuestos]);
    const opcionesEstado = [
        { label: 'Activo', value: true },
        { label: 'Inactivo', value: false }
    ];

    /* --- Alta / edición general (#78) --- */

    const abrirNuevo = () => {
        setEditando(null);
        setFormulario(FORMULARIO_VACIO);
        setErrores({});
        setDialogo(true);
    };

    const abrirEdicion = (servicio: Servicio) => {
        setEditando(servicio);
        setFormulario({
            codigoInterno: servicio.codigoInterno,
            nombre: servicio.nombre,
            descripcion: servicio.descripcion ?? '',
            categoriaServicioId: servicio.categoriaId,
            impuestoId: servicio.impuestoId,
            precioBase: servicio.precioBase,
            estado: servicio.activo
        });
        setErrores({});
        setDialogo(true);
    };

    const validar = (): boolean => {
        const nuevosErrores: Partial<Record<keyof FormularioServicio, string>> = {};

        if (!formulario.codigoInterno.trim()) {
            nuevosErrores.codigoInterno = 'Debe ingresar el código interno.';
        }
        if (!formulario.nombre.trim()) {
            nuevosErrores.nombre = 'Debe ingresar el nombre.';
        }
        if (formulario.categoriaServicioId === null) {
            nuevosErrores.categoriaServicioId = 'Debe seleccionar una categoría.';
        }
        if (formulario.impuestoId === null) {
            nuevosErrores.impuestoId = 'Debe seleccionar un impuesto.';
        }
        if (!editando && (formulario.precioBase === null || formulario.precioBase <= 0)) {
            nuevosErrores.precioBase = MENSAJE_PRECIO_INVALIDO;
        }

        setErrores(nuevosErrores);
        return Object.keys(nuevosErrores).length === 0;
    };

    const guardar = async () => {
        if (!validar()) {
            return;
        }

        setGuardando(true);

        try {
            if (editando) {
                /* La edición general **nunca** manda `precioBase`: eso es el #79. */
                const cambios: CambiosDeServicio = {
                    codigoInterno: formulario.codigoInterno.trim(),
                    nombre: formulario.nombre.trim(),
                    descripcion: formulario.descripcion.trim() || undefined,
                    categoriaServicioId: formulario.categoriaServicioId ?? undefined,
                    impuestoId: formulario.impuestoId ?? undefined,
                    estado: formulario.estado
                };
                const actualizado = await serviciosService.actualizar(editando.id, cambios);
                setServicios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
            } else {
                const datos: ServicioNuevo = {
                    codigoInterno: formulario.codigoInterno.trim(),
                    nombre: formulario.nombre.trim(),
                    descripcion: formulario.descripcion.trim() || undefined,
                    categoriaServicioId: formulario.categoriaServicioId as number,
                    precioBase: formulario.precioBase as number,
                    impuestoId: formulario.impuestoId as number,
                    estado: formulario.estado
                };
                const creado = await serviciosService.crear(datos);
                setServicios((previos) => [...previos, creado]);
            }

            setDialogo(false);
            toast.current?.show({ severity: 'success', summary: editando ? 'Servicio actualizado' : 'Servicio creado', detail: formulario.nombre.trim(), life: 3000 });
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 4000 });
        } finally {
            setGuardando(false);
        }
    };

    const cambiarEstado = async (servicio: Servicio) => {
        try {
            const actualizado = await serviciosService.cambiarEstado(servicio.id, !servicio.activo);
            setServicios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(excepcion, 'No se pudo cambiar el estado.'), life: 4000 });
        }
    };

    const confirmarEstado = (servicio: Servicio) =>
        confirmDialog({
            message: `¿${servicio.activo ? 'Desactivar' : 'Activar'} el servicio "${servicio.nombre}"?`,
            header: 'Cambiar estado',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: servicio.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            acceptClassName: servicio.activo ? 'p-button-danger' : undefined,
            accept: () => cambiarEstado(servicio)
        });

    const eliminar = (servicio: Servicio) =>
        confirmDialog({
            message: `¿Eliminar "${servicio.nombre}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await serviciosService.eliminar(servicio.id);
                    setServicios((previos) => previos.filter((item) => item.id !== servicio.id));
                    toast.current?.show({ severity: 'success', summary: 'Servicio eliminado', detail: servicio.nombre, life: 3000 });
                } catch (excepcion) {
                    const detalle = detalleDelFallo(excepcion, 'No se pudo eliminar el servicio.');
                    if (detalle.toLowerCase().includes('asociad') && servicio.activo) {
                        confirmDialog({
                            message: `${detalle} ¿Desea desactivarlo?`,
                            header: 'No se puede eliminar',
                            acceptLabel: 'Desactivar',
                            rejectLabel: 'Cerrar',
                            acceptClassName: 'p-button-danger',
                            accept: () => cambiarEstado(servicio)
                        });
                    } else {
                        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 4000 });
                    }
                }
            }
        });

    /* --- Diálogo de precio (#79), sin tocar --- */

    const abrirPrecio = (servicio: Servicio) => {
        setEditandoPrecio(servicio);
        setPrecioNuevo(servicio.precioBase);
        setErrorDePrecio(null);
    };

    /** Criterios 2, 3 y 5. */
    const guardarPrecio = () => {
        if (!editandoPrecio) {
            return;
        }

        /* Criterio 5, antes de llamar: el literal es el mismo que devuelve el procedimiento. */
        if (precioNuevo === null || precioNuevo <= 0) {
            setErrorDePrecio(MENSAJE_PRECIO_INVALIDO);
            return;
        }

        if (precioNuevo === editandoPrecio.precioBase) {
            setEditandoPrecio(null);
            return;
        }

        confirmDialog({
            /* Criterio 2: la confirmación **muestra el anterior y el nuevo**. */
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_DE_PRECIO}</span>
                    <span className="font-medium">{detalleDelCambio(enColones(editandoPrecio.precioBase), enColones(precioNuevo))}</span>
                    <small className="text-500">{AVISO_DOCUMENTOS_CONSERVAN_PRECIO}</small>
                </div>
            ),
            header: `Precio de ${editandoPrecio.nombre}`,
            icon: 'pi pi-dollar',
            acceptLabel: 'Aplicar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho y este mensaje es largo. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setGuardandoPrecio(true);

                try {
                    const actualizado = await serviciosService.actualizarPrecio(editandoPrecio.id, precioNuevo);
                    setServicios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
                    setEditandoPrecio(null);
                    toast.current?.show({ severity: 'success', summary: MENSAJE_PRECIO_ACTUALIZADO, detail: actualizado.nombre, life: 4000 });
                } catch (excepcion) {
                    /* El diálogo no se cierra: el valor escrito se conserva para corregirlo. */
                    toast.current?.show({ severity: 'error', summary: MENSAJE_PRECIO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                } finally {
                    setGuardandoPrecio(false);
                }
            }
        });
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column lg:flex-row lg:align-items-center lg:justify-content-between gap-3">
                <h5 className="m-0">Servicios</h5>
                <div className="flex flex-column sm:flex-row gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    <Dropdown
                        value={filtroCategoria}
                        options={opcionesCategoria}
                        onChange={(evento) => setFiltroCategoria(evento.value)}
                        placeholder="Categoría"
                        showClear
                        className="w-full sm:w-12rem"
                    />
                    <Dropdown
                        value={filtroEstado}
                        options={opcionesEstado}
                        onChange={(evento) => setFiltroEstado(evento.value)}
                        placeholder="Estado"
                        showClear
                        className="w-full sm:w-10rem"
                    />
                    {puedeModificar && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevo} />}
                </div>
            </div>
            {/* Criterio 4, dicho antes de que alguien pregunte. */}
            <span className="text-500 text-sm">{AVISO_DOCUMENTOS_CONSERVAN_PRECIO}</span>
        </div>
    );

    return (
        <div>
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
                value={serviciosFiltrados}
                loading={cargando || permisos.cargando}
                dataKey="id"
                header={encabezado}
                filters={filtros}
                globalFilterFields={['codigoInterno', 'nombre', 'categoria']}
                paginator
                rows={10}
                rowsPerPageOptions={[10, 25, 50]}
                emptyMessage={mensajeDeGrillaVacia}
                responsiveLayout="scroll"
                sortField="nombre"
                sortOrder={1}
            >
                <Column field="codigoInterno" header="Código" sortable />
                <Column field="nombre" header="Servicio" sortable />
                <Column field="categoria" header="Categoría" body={(fila: Servicio) => fila.categoria ?? '—'} sortable />
                <Column field="precioBase" header="Precio base" body={(fila: Servicio) => enColones(fila.precioBase)} sortable />
                <Column header="Impuesto" body={(fila: Servicio) => (fila.porcentajeImpuesto === null ? '—' : `${fila.porcentajeImpuesto}%`)} />
                {/*
                  * Lo que el criterio 4 protege, a la vista: cambiar el precio no toca estos
                  * documentos, y verlos hace que el número deje de dar miedo.
                  */}
                <Column
                    header="En documentos"
                    body={(fila: Servicio) => (
                        <div className="flex flex-wrap gap-1">
                            <Tag value={`${fila.usosEnOrdenes} órdenes`} severity={fila.usosEnOrdenes > 0 ? 'info' : undefined} />
                            <Tag value={`${fila.usosEnCotizaciones} cotizaciones`} severity={fila.usosEnCotizaciones > 0 ? 'info' : undefined} />
                        </div>
                    )}
                />
                <Column header="Estado" body={(fila: Servicio) => <Tag value={fila.activo ? 'Activo' : 'Inactivo'} severity={fila.activo ? 'success' : 'danger'} />} />
                <Column
                    header="Acciones"
                    headerStyle={{ width: '16rem' }}
                    body={(fila: Servicio) => (
                        <div className="flex gap-2 justify-content-end">
                            {puedeModificarPrecio && <Button label="Precio" icon="pi pi-dollar" size="small" outlined onClick={() => abrirPrecio(fila)} />}
                            {puedeModificar && (
                                <>
                                    <Button icon="pi pi-pencil" rounded text tooltip="Editar" onClick={() => abrirEdicion(fila)} />
                                    <Button
                                        icon={fila.activo ? 'pi pi-ban' : 'pi pi-check-circle'}
                                        rounded
                                        text
                                        severity={fila.activo ? 'warning' : 'success'}
                                        tooltip={fila.activo ? 'Desactivar' : 'Activar'}
                                        onClick={() => confirmarEstado(fila)}
                                    />
                                    <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" onClick={() => eliminar(fila)} />
                                </>
                            )}
                        </div>
                    )}
                />
            </DataTable>

            {/* --- Alta / edición general (#78) --- */}
            <Dialog
                header={editando ? `Editar ${editando.nombre}` : 'Nuevo servicio'}
                visible={dialogo}
                onHide={() => setDialogo(false)}
                modal
                style={{ width: '40rem' }}
                breakpoints={{ '960px': '95vw' }}
                draggable={false}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" severity="secondary" outlined onClick={() => setDialogo(false)} disabled={guardando} />
                        <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label htmlFor="codigoInterno">Código interno *</label>
                        <InputText
                            id="codigoInterno"
                            value={formulario.codigoInterno}
                            maxLength={15}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, codigoInterno: evento.target.value }))}
                            className={classNames('w-full', { 'p-invalid': errores.codigoInterno })}
                            autoFocus
                        />
                        {errores.codigoInterno && <small className="p-error">{errores.codigoInterno}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="nombre">Nombre *</label>
                        <InputText
                            id="nombre"
                            value={formulario.nombre}
                            maxLength={100}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, nombre: evento.target.value }))}
                            className={classNames('w-full', { 'p-invalid': errores.nombre })}
                        />
                        {errores.nombre && <small className="p-error">{errores.nombre}</small>}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="descripcion">Descripción</label>
                        <InputTextarea
                            id="descripcion"
                            value={formulario.descripcion}
                            maxLength={300}
                            rows={3}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, descripcion: evento.target.value }))}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="categoriaServicioId">Categoría *</label>
                        <Dropdown
                            inputId="categoriaServicioId"
                            value={formulario.categoriaServicioId}
                            options={opcionesCategoria}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, categoriaServicioId: evento.value }))}
                            placeholder="Seleccione una categoría"
                            className={classNames('w-full', { 'p-invalid': errores.categoriaServicioId })}
                        />
                        {errores.categoriaServicioId && <small className="p-error">{errores.categoriaServicioId}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="impuestoId">Impuesto *</label>
                        <Dropdown
                            inputId="impuestoId"
                            value={formulario.impuestoId}
                            options={opcionesImpuesto}
                            onChange={(evento) => setFormulario((previo) => ({ ...previo, impuestoId: evento.value }))}
                            placeholder="Seleccione un impuesto"
                            className={classNames('w-full', { 'p-invalid': errores.impuestoId })}
                        />
                        {errores.impuestoId && <small className="p-error">{errores.impuestoId}</small>}
                    </div>

                    {/*
                      * El precio **sólo en el alta**: en edición se cambia por el diálogo separado del
                      * #79, porque `servicios/modificar` y `servicios/modificar-precio` son permisos
                      * distintos a propósito.
                      */}
                    {!editando && (
                        <div className="field col-12 md:col-6">
                            <label htmlFor="precioBase">Precio base *</label>
                            <InputNumber
                                inputId="precioBase"
                                value={formulario.precioBase}
                                onValueChange={(evento) => setFormulario((previo) => ({ ...previo, precioBase: evento.value ?? null }))}
                                min={0}
                                mode="currency"
                                currency="CRC"
                                locale="es-CR"
                                className={classNames('w-full', { 'p-invalid': errores.precioBase })}
                            />
                            {errores.precioBase && <small className="p-error">{errores.precioBase}</small>}
                        </div>
                    )}

                    <div className="field col-12 flex align-items-center gap-2">
                        <InputSwitch checked={formulario.estado} onChange={(evento) => setFormulario((previo) => ({ ...previo, estado: evento.value }))} />
                        <span>{formulario.estado ? 'Activo' : 'Inactivo'}</span>
                    </div>
                </div>
            </Dialog>

            {/* --- El cambio de precio (criterios 2, 3 y 5 del #79) --- */}
            <Dialog
                header={editandoPrecio ? `Precio de ${editandoPrecio.nombre}` : 'Precio'}
                visible={Boolean(editandoPrecio)}
                style={{ width: '32rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setEditandoPrecio(null)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setEditandoPrecio(null)} disabled={guardandoPrecio} />
                        <Button label="Continuar" icon="pi pi-check" onClick={guardarPrecio} loading={guardandoPrecio} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label>Precio actual</label>
                        <InputText value={enColones(editandoPrecio?.precioBase ?? null)} readOnly className="w-full" />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="precioNuevo">Precio nuevo *</label>
                        {/*
                          * §11.1 de la guía: **`InputNumber` confirma al perder el foco.** Con
                          * `onValueChange` el estado sigue al valor, así que aplicar el cambio con el
                          * campo enfocado manda lo que el usuario ve y no el precio anterior — el
                          * defecto que apareció tres veces en el bloque anterior.
                          */}
                        <InputNumber
                            inputId="precioNuevo"
                            value={precioNuevo}
                            onValueChange={(evento) => setPrecioNuevo(evento.value ?? null)}
                            min={0}
                            mode="currency"
                            currency="CRC"
                            locale="es-CR"
                            className="w-full"
                        />
                        {errorDePrecio && <small className="p-error block mt-1">{errorDePrecio}</small>}
                    </div>

                    <div className="col-12">
                        {/* §2.b: la bitácora es el histórico. Se dice dónde queda el cambio. */}
                        <Message severity="info" className="w-full" text={AVISO_CAMBIO_EN_BITACORA} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

/* ============================================================
   PESTAÑA: CATEGORÍAS DE SERVICIOS (#80)
   ============================================================ */

const CategoriasServiciosPanel = () => {
    const [categorias, setCategorias] = useState<CategoriaServicio[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorCarga, setErrorCarga] = useState<string | null>(null);
    const [dialogo, setDialogo] = useState(false);
    const [editando, setEditando] = useState<CategoriaServicio | null>(null);
    const [nombre, setNombre] = useState('');
    const [activo, setActivo] = useState(true);
    const [errorNombre, setErrorNombre] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('servicios');
    const puedeEscribir = permisos.tiene('servicios/categorias/modificar');

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            setCategorias(await categoriasServiciosService.listar());
            setErrorCarga(null);
        } catch (error) {
            setCategorias([]);
            setErrorCarga(detalleDelFallo(error, 'No se pudieron cargar las categorías.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    const abrirNuevo = () => {
        setEditando(null);
        setNombre('');
        setActivo(true);
        setErrorNombre(null);
        setDialogo(true);
    };

    const abrirEdicion = (cat: CategoriaServicio) => {
        setEditando(cat);
        setNombre(cat.nombre);
        setActivo(cat.activo);
        setErrorNombre(null);
        setDialogo(true);
    };

    const validar = (): boolean => {
        if (!nombre.trim()) {
            setErrorNombre('Debe ingresar el nombre.');
            return false;
        }
        setErrorNombre(null);
        return true;
    };

    const guardar = async () => {
        if (!validar()) return;
        setGuardando(true);
        try {
            if (editando) {
                const cambios: CambiosDeCategoriaServicio = { nombre: nombre.trim(), activo };
                const actualizado = await categoriasServiciosService.actualizar(editando.id, cambios);
                setCategorias((prev) => prev.map((c) => (c.id === actualizado.id ? actualizado : c)));
            } else {
                const datos: CategoriaServicioNuevo = { nombre: nombre.trim(), activo };
                const creado = await categoriasServiciosService.crear(datos);
                setCategorias((prev) => [...prev, creado]);
            }
            setDialogo(false);
            toast.current?.show({ severity: 'success', summary: editando ? 'Categoría actualizada' : 'Categoría creada', detail: nombre.trim(), life: 3000 });
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo guardar el registro, intente nuevamente.'), life: 4000 });
        } finally {
            setGuardando(false);
        }
    };

    const cambiarEstado = async (cat: CategoriaServicio) => {
        try {
            const actualizado = await categoriasServiciosService.cambiarEstado(cat.id, !cat.activo);
            setCategorias((prev) => prev.map((c) => (c.id === actualizado.id ? actualizado : c)));
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo cambiar el estado.'), life: 4000 });
        }
    };

    const confirmarEstado = (cat: CategoriaServicio) =>
        confirmDialog({
            message: `¿${cat.activo ? 'Desactivar' : 'Activar'} la categoría "${cat.nombre}"?`,
            header: 'Cambiar estado',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: cat.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            acceptClassName: cat.activo ? 'p-button-danger' : undefined,
            accept: () => cambiarEstado(cat)
        });

    const eliminar = (cat: CategoriaServicio) =>
        confirmDialog({
            message: `¿Eliminar "${cat.nombre}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await categoriasServiciosService.eliminar(cat.id);
                    setCategorias((prev) => prev.filter((c) => c.id !== cat.id));
                    toast.current?.show({ severity: 'success', summary: 'Categoría eliminada', detail: cat.nombre, life: 3000 });
                } catch (error) {
                    const detalle = detalleDelFallo(error, 'No se pudo eliminar la categoría.');
                    if (detalle.toLowerCase().includes('asociad') && cat.activo && puedeEscribir) {
                        confirmDialog({
                            message: `${detalle} ¿Desea desactivarla?`,
                            header: 'No se puede eliminar',
                            acceptLabel: 'Desactivar',
                            rejectLabel: 'Cerrar',
                            acceptClassName: 'p-button-danger',
                            accept: () => cambiarEstado(cat)
                        });
                    } else {
                        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 4000 });
                    }
                }
            }
        });

    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);
    const soloLectura = Boolean(editando) && !puedeEscribir;

    return (
        <div>
            <Toast ref={toast} />
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3 mb-4">
                <div className="flex align-items-center gap-2">
                    <h5 className="m-0">Categorías de servicios</h5>
                    {!puedeEscribir && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
                </div>
                <div className="flex gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                    </span>
                    {puedeEscribir && <Button label="Nueva" icon="pi pi-plus" onClick={abrirNuevo} />}
                </div>
            </div>
            {errorCarga && <Message severity="error" className="w-full mb-3" text={errorCarga} />}
            <DataTable
                value={categorias}
                loading={cargando || permisos.cargando}
                dataKey="id"
                filters={filtros}
                globalFilterFields={['nombre']}
                paginator
                rows={10}
                rowsPerPageOptions={[10, 25, 50]}
                emptyMessage={filtro ? 'No se encontraron categorías.' : 'No hay categorías registradas.'}
                responsiveLayout="scroll"
            >
                <Column field="nombre" header="Nombre" sortable />
                <Column header="Estado" body={(cat: CategoriaServicio) => <Tag value={cat.activo ? 'Activo' : 'Inactivo'} severity={cat.activo ? 'success' : 'danger'} />} />
                <Column
                    body={(cat: CategoriaServicio) => (
                        <div className="flex gap-2 justify-content-end">
                            <Button icon={puedeEscribir ? 'pi pi-pencil' : 'pi pi-eye'} rounded text tooltip={puedeEscribir ? 'Editar' : 'Ver'} onClick={() => abrirEdicion(cat)} />
                            {puedeEscribir && (
                                <>
                                    <Button
                                        icon={cat.activo ? 'pi pi-ban' : 'pi pi-check-circle'}
                                        rounded
                                        text
                                        severity={cat.activo ? 'warning' : 'success'}
                                        tooltip={cat.activo ? 'Desactivar' : 'Activar'}
                                        onClick={() => confirmarEstado(cat)}
                                    />
                                    <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" onClick={() => eliminar(cat)} />
                                </>
                            )}
                        </div>
                    )}
                    style={{ width: '12rem' }}
                />
            </DataTable>
            <Dialog
                visible={dialogo}
                onHide={() => setDialogo(false)}
                header={`${editando ? 'Editar' : 'Nueva'} categoría`}
                modal
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" severity="secondary" outlined onClick={() => setDialogo(false)} />
                        <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                }
                style={{ width: '32rem' }}
                breakpoints={{ '640px': '95vw' }}
                draggable={false}
            >
                <div className="field">
                    <label htmlFor="nombre-cat-serv">Nombre *</label>
                    <InputText
                        id="nombre-cat-serv"
                        value={nombre}
                        maxLength={100}
                        disabled={soloLectura}
                        onChange={(e) => setNombre(e.target.value)}
                        className={classNames('w-full', { 'p-invalid': errorNombre })}
                        autoFocus
                    />
                    {errorNombre && <small className="p-error">{errorNombre}</small>}
                </div>
                {!editando && (
                    <div className="flex align-items-center gap-2">
                        <InputSwitch checked={activo} onChange={(e) => setActivo(e.value)} />
                        <span>{activo ? 'Activo' : 'Inactivo'}</span>
                    </div>
                )}
            </Dialog>
        </div>
    );
};

/* ============================================================
   PÁGINA PRINCIPAL CON PESTAÑAS
   ============================================================ */

const ServiciosPage = () => {
    const [pestanaActiva, setPestanaActiva] = useState(0);

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <ConfirmDialog />
                    <TabView activeIndex={pestanaActiva} onTabChange={(e) => setPestanaActiva(e.index)}>
                        <TabPanel header="Servicios" leftIcon="pi pi-wrench mr-2">
                            <ServiciosPanel />
                        </TabPanel>
                        <TabPanel header="Categorías" leftIcon="pi pi-tags mr-2">
                            <CategoriasServiciosPanel />
                        </TabPanel>
                    </TabView>
                </div>
            </div>
        </div>
    );
};

export default ServiciosPage;
