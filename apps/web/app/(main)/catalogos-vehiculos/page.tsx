'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { DefinicionDeCatalogo, ElementoDeCatalogo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    CONFIRMAR_CAMBIO_DE_ESTADO,
    DEFINICIONES_DE_CATALOGO,
    DETALLE_CAMBIO_DE_ESTADO,
    MENSAJE_BORRADO_FALLIDO,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_GUARDADO_FALLIDO,
    MENSAJE_MARCA_REQUERIDA,
    MENSAJE_NOMBRE_REQUERIDO,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_ELEMENTOS
} from '../../../data/catalogos-vehiculos';
import { ErrorDeNegocio, ErrorHttp, catalogosVehiculosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

/**
 * Los cinco catálogos de vehículos (#48) en **una** pantalla con cinco pestañas.
 *
 * Un componente parametrizado y no cinco: los cinco CRUD son idénticos salvo el desplegable de
 * marca de modelos (criterio 2), y cinco copias habrían sido cinco lugares donde arreglar el
 * mismo bug. Del lado del SQL sí hay veinticinco procedimientos escritos uno por uno, porque
 * ahí la alternativa —un genérico con la tabla por parámetro— es SQL dinámico, que el criterio
 * 6 del #39 prohíbe. La repetición se paga donde no cuesta seguridad.
 */

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const CatalogosVehiculosPage = () => {
    /**
     * Las pestañas vienen de la API (`GET /catalogos-vehiculos`), con la lista local como
     * respaldo: la pantalla no puede quedarse sin pestañas por una petición perdida. Y así
     * agregar un catálogo en el servidor lo hace aparecer acá sin tocar el front.
     */
    const [definiciones, setDefiniciones] = useState<DefinicionDeCatalogo[]>(DEFINICIONES_DE_CATALOGO);
    const [pestania, setPestania] = useState(0);

    const [elementos, setElementos] = useState<ElementoDeCatalogo[]>([]);
    const [marcas, setMarcas] = useState<ElementoDeCatalogo[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<ElementoDeCatalogo | null>(null);
    const [nombre, setNombre] = useState('');
    const [marcaId, setMarcaId] = useState<number | null>(null);
    const [activo, setActivo] = useState(true);
    const [errorNombre, setErrorNombre] = useState<string | null>(null);
    const [errorMarca, setErrorMarca] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('catalogos');
    /**
     * Las tres claves las estrena este tiquete: el catálogo de permisos no tenía ninguna de
     * catálogos (§2.f). La historia de usuario habla de «Administrador o Encargado de
     * inventario», así que colgar la pantalla de `vehiculos/modificar` habría exigido permiso
     * de vehículos para agregar una marca.
     */
    const puedeRegistrar = permisos.tiene('catalogos/registrar');
    const puedeDesactivar = permisos.tiene('catalogos/desactivar');

    const definicion = definiciones[pestania] ?? DEFINICIONES_DE_CATALOGO[0];

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    const cargar = useCallback(async (clave: DefinicionDeCatalogo) => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setElementos(await catalogosVehiculosService.listar(clave.clave));
        } catch (error) {
            setElementos([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, []);

    /** Las definiciones, una sola vez. Si falla, se queda la lista local. */
    useEffect(() => {
        catalogosVehiculosService
            .listarDefiniciones()
            .then((leidas) => leidas.length > 0 && setDefiniciones(leidas))
            .catch(() => undefined);
    }, []);

    /** El catálogo de la pestaña activa. Cambiar de pestaña limpia el buscador. */
    useEffect(() => {
        setFiltro('');
        cargar(definicion);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [definicion.clave]);

    /**
     * Las marcas, para el desplegable del diálogo de modelos (criterio 2). Se piden una sola
     * vez y aparte: son el catálogo de otra pestaña, y pedirlas dentro de `cargar` haría dos
     * peticiones cada vez que se cambia de pestaña.
     *
     * **Sólo las activas**, más la ya asignada al editar — la regla del #41 que el #44 aplica
     * en el alta de vehículos, acá aplicada al alta de modelos.
     */
    useEffect(() => {
        if (!puedeRegistrar) {
            return;
        }

        catalogosVehiculosService
            .listar('marcas')
            .then(setMarcas)
            .catch(() => setMarcas([]));
    }, [puedeRegistrar]);

    const marcasDisponibles = useMemo(() => marcas.filter((marca) => marca.activo || marca.id === editando?.marcaId), [marcas, editando]);

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setEditando(null);
        setNombre('');
        setMarcaId(null);
        setActivo(true);
        setErrorNombre(null);
        setErrorMarca(null);
        setDialogoVisible(true);
    };

    const abrirEdicion = (elemento: ElementoDeCatalogo) => {
        setEditando(elemento);
        setNombre(elemento.nombre);
        setMarcaId(elemento.marcaId ?? null);
        setActivo(elemento.activo);
        setErrorNombre(null);
        setErrorMarca(null);
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrorNombre(null);
        setErrorMarca(null);
    };

    /** Criterio 3, primera mitad, y criterio 2 cuando el catálogo es modelos. */
    const validar = (): boolean => {
        const sinNombre = !nombre.trim();
        const sinMarca = definicion.exigeMarca && !marcaId;

        setErrorNombre(sinNombre ? MENSAJE_NOMBRE_REQUERIDO : null);
        setErrorMarca(sinMarca ? MENSAJE_MARCA_REQUERIDA : null);

        return !sinNombre && !sinMarca;
    };

    /** Si falla, el diálogo **sigue abierto con los datos**: es el criterio de siempre. */
    const guardar = async () => {
        if (!validar()) {
            return;
        }

        setGuardando(true);

        try {
            if (editando) {
                /*
                 * Sin `activo`: el estado va por su propio endpoint y el PATCH general responde
                 * 400 si le llega. El diálogo lo muestra en edición pero no lo cambia.
                 */
                const actualizado = await catalogosVehiculosService.actualizar(definicion.clave, editando.id, {
                    nombre: nombre.trim(),
                    ...(definicion.exigeMarca && marcaId ? { marcaId } : {})
                });

                setElementos((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
                toast.current?.show({ severity: 'success', summary: `${definicion.etiqueta} actualizada`, detail: actualizado.nombre, life: 3000 });
            } else {
                const creado = await catalogosVehiculosService.crear(definicion.clave, {
                    nombre: nombre.trim(),
                    ...(definicion.exigeMarca && marcaId ? { marcaId } : {}),
                    activo
                });

                setElementos((previos) => [...previos, creado]);
                toast.current?.show({ severity: 'success', summary: `${definicion.etiqueta} creada`, detail: creado.nombre, life: 3000 });

                // Si se agregó una marca, el desplegable de modelos tiene que verla.
                if (definicion.clave === 'marcas') {
                    setMarcas((previas) => [...previas, creado]);
                }
            }

            cerrarDialogo();
        } catch (error) {
            mostrarError(error, MENSAJE_GUARDADO_FALLIDO);
        } finally {
            setGuardando(false);
        }
    };

    /* --- estado y borrado --- */

    const cambiarEstado = async (elemento: ElementoDeCatalogo) => {
        try {
            const actualizado = await catalogosVehiculosService.cambiarEstado(definicion.clave, elemento.id, !elemento.activo);
            setElementos((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

            if (definicion.clave === 'marcas') {
                setMarcas((previas) => previas.map((item) => (item.id === actualizado.id ? actualizado : item)));
            }

            toast.current?.show({
                severity: 'success',
                summary: actualizado.activo ? 'Registro activado' : 'Registro desactivado',
                detail: actualizado.nombre,
                life: 3000
            });
        } catch (error) {
            mostrarError(error, MENSAJE_ESTADO_FALLIDO);
        }
    };

    /**
     * Confirmación en los dos sentidos, con el mismo criterio que el #41 y el #45. La segunda
     * línea explica el criterio 5: deja de ofrecerse en las altas y **sigue** donde ya se usa.
     * Todo el trabajo va dentro de `accept`.
     */
    const confirmarCambioDeEstado = (elemento: ElementoDeCatalogo) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_DE_ESTADO}</span>
                    {elemento.activo && <small className="text-500">{DETALLE_CAMBIO_DE_ESTADO}</small>}
                </div>
            ),
            header: elemento.activo ? `Desactivar ${definicion.etiqueta.toLowerCase()}` : `Activar ${definicion.etiqueta.toLowerCase()}`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: elemento.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            acceptClassName: elemento.activo ? 'p-button-danger' : undefined,
            accept: () => cambiarEstado(elemento)
        });
    };

    const confirmarEliminar = (elemento: ElementoDeCatalogo) => {
        confirmDialog({
            message: `¿Eliminar "${elemento.nombre}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await catalogosVehiculosService.eliminar(definicion.clave, elemento.id);
                    setElementos((previos) => previos.filter((item) => item.id !== elemento.id));
                    toast.current?.show({ severity: 'success', summary: 'Registro eliminado', detail: elemento.nombre, life: 3000 });
                } catch (error) {
                    /*
                     * Criterio 4: el rechazo trae el literal **y** qué hay asociado —lo contó el
                     * procedimiento sobre las llaves foráneas medidas de ese catálogo—, y la
                     * alternativa se ofrece en el mismo diálogo donde se da la noticia.
                     */
                    const detalle = detalleDelFallo(error, MENSAJE_BORRADO_FALLIDO);

                    if (elemento.activo && puedeDesactivar) {
                        confirmDialog({
                            message: `${detalle} ¿Desea desactivarlo? Deja de ofrecerse en las altas y sigue visible donde ya se usa.`,
                            header: 'No se puede eliminar',
                            icon: 'pi pi-info-circle',
                            /*
                             * Sin tope de ancho PrimeReact estira el diálogo a casi toda la
                             * ventana, porque el mensaje trae el conteo de las tablas que
                             * referencian al registro. Mismo arreglo que en clientes y
                             * vehículos.
                             */
                            style: { maxWidth: '32rem' },
                            acceptLabel: 'Desactivar',
                            rejectLabel: 'Cerrar',
                            accept: () => cambiarEstado(elemento)
                        });
                        return;
                    }

                    mostrarError(error, MENSAJE_BORRADO_FALLIDO);
                }
            }
        });
    };

    /* --- render --- */

    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_ELEMENTOS;

    const columnaAcciones = (elemento: ElementoDeCatalogo) => (
        <div className="flex gap-2 justify-content-end">
            <Button
                icon={puedeRegistrar ? 'pi pi-pencil' : 'pi pi-eye'}
                rounded
                text
                tooltip={puedeRegistrar ? 'Editar' : 'Ver'}
                tooltipOptions={{ position: 'top' }}
                onClick={() => abrirEdicion(elemento)}
            />
            {puedeDesactivar && (
                <Button
                    icon={elemento.activo ? 'pi pi-ban' : 'pi pi-check-circle'}
                    rounded
                    text
                    severity={elemento.activo ? 'warning' : 'success'}
                    tooltip={elemento.activo ? 'Desactivar' : 'Activar'}
                    tooltipOptions={{ position: 'top' }}
                    onClick={() => confirmarCambioDeEstado(elemento)}
                />
            )}
            {puedeDesactivar && (
                <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(elemento)} />
            )}
        </div>
    );

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h6 className="m-0">{definicion.titulo}</h6>
                {!puedeRegistrar && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
            </div>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." />
                </span>
                {puedeRegistrar && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevo} />}
            </div>
        </div>
    );

    /** En edición sin `catalogos/registrar` el diálogo es una vista. */
    const soloVer = Boolean(editando) && !puedeRegistrar;

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label={soloVer ? 'Cerrar' : 'Cancelar'} severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            {!soloVer && <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />}
        </div>
    );

    /**
     * La misma grilla para las cinco pestañas. La columna de marca sólo aparece en modelos: es
     * la única diferencia real entre los cinco catálogos.
     */
    const grilla = (
        <>
            {errorDeCarga && (
                <Message
                    severity="error"
                    className="w-full mb-3"
                    content={
                        <div className="flex flex-wrap align-items-center justify-content-between gap-3 w-full">
                            <span>{errorDeCarga}</span>
                            <Button label="Reintentar" icon="pi pi-refresh" size="small" onClick={() => cargar(definicion)} loading={cargando} />
                        </div>
                    }
                />
            )}

            <DataTable
                value={elementos}
                loading={cargando || permisos.cargando}
                dataKey="id"
                header={encabezado}
                filters={filtros}
                globalFilterFields={definicion.exigeMarca ? ['nombre', 'marca'] : ['nombre']}
                paginator
                rows={10}
                rowsPerPageOptions={[10, 25, 50]}
                emptyMessage={mensajeDeGrillaVacia}
                responsiveLayout="scroll"
            >
                <Column field="nombre" header="Nombre" sortable />
                {definicion.exigeMarca && <Column field="marca" header="Marca" sortable style={{ width: '14rem' }} />}
                <Column
                    header="Estado"
                    sortable
                    sortField="activo"
                    style={{ width: '9rem' }}
                    body={(e: ElementoDeCatalogo) => <Tag value={e.activo ? 'Activo' : 'Inactivo'} severity={e.activo ? 'success' : 'danger'} />}
                />
                <Column body={columnaAcciones} style={{ width: '10rem' }} />
            </DataTable>
        </>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    <h5>Catálogos de vehículos</h5>

                    {/*
                      * Criterio 1: una pestaña por catálogo. `activeIndex` controlado porque
                      * cambiar de pestaña dispara la carga del catálogo y limpia el buscador.
                      */}
                    <TabView activeIndex={pestania} onTabChange={(e) => setPestania(e.index)}>
                        {definiciones.map((item) => (
                            <TabPanel key={item.clave} header={item.titulo}>
                                {/* Sólo la pestaña activa monta la grilla: `TabView` no renderiza las otras. */}
                                {grilla}
                            </TabPanel>
                        ))}
                    </TabView>

                    <Dialog
                        visible={dialogoVisible}
                        onHide={cerrarDialogo}
                        header={`${editando ? 'Editar' : 'Nuevo'} ${definicion.etiqueta.toLowerCase()}`}
                        footer={pieDelDialogo}
                        modal
                        style={{ width: '32rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                    >
                        <div className="formgrid grid pt-2">
                            {/*
                              * Criterio 2: los modelos exigen marca. Sólo las **activas**, más
                              * la ya asignada al editar — la regla del #41, acá aplicada al
                              * alta de modelos.
                              */}
                            {definicion.exigeMarca && (
                                <div className="field col-12">
                                    <label htmlFor="marcaId">Marca *</label>
                                    <Dropdown
                                        inputId="marcaId"
                                        value={marcaId}
                                        options={marcasDisponibles}
                                        optionLabel="nombre"
                                        optionValue="id"
                                        filter
                                        disabled={soloVer}
                                        placeholder={marcasDisponibles.length === 0 ? 'Sin marcas disponibles' : 'Seleccione'}
                                        onChange={(e) => setMarcaId(e.value as number)}
                                        className={classNames('w-full', { 'p-invalid': errorMarca })}
                                    />
                                    {errorMarca && <small className="p-error block mt-1">{errorMarca}</small>}
                                </div>
                            )}

                            <div className="field col-12">
                                <label htmlFor="nombre">Nombre *</label>
                                <InputText
                                    id="nombre"
                                    value={nombre}
                                    maxLength={100}
                                    disabled={soloVer}
                                    onChange={(e) => setNombre(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errorNombre })}
                                    autoFocus
                                />
                                {errorNombre && <small className="p-error block mt-1">{errorNombre}</small>}
                                {definicion.exigeMarca && <small className="text-500">El nombre puede repetirse en otra marca, pero no dentro de la misma.</small>}
                            </div>

                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    {/* En edición el estado se cambia desde la fila, no acá. */}
                                    <InputSwitch checked={activo} disabled={Boolean(editando) || soloVer} onChange={(e) => setActivo(e.value as boolean)} />
                                    <span>{activo ? 'Activo' : 'Inactivo'}</span>
                                    {editando && <small className="text-500">Se cambia desde el botón de la fila.</small>}
                                </div>
                            </div>
                        </div>
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default CatalogosVehiculosPage;
