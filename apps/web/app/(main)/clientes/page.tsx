'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Cliente, ClienteNuevo, TipoIdentificacion } from '@/types';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_CORREO_INVALIDO, MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    CONFIRMAR_CAMBIO_DE_ESTADO,
    DETALLE_CAMBIO_DE_ESTADO,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_BORRADO_FALLIDO,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_CLIENTES,
    MENSAJE_SIN_COINCIDENCIAS,
} from '../../../data/clientes';
import { ErrorDeNegocio, ErrorHttp, clientesService, tiposIdentificacionesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import HistorialDelCliente from './HistorialDelCliente';

type Errores = Partial<Record<'tipoIdentificacionId' | 'identificacion' | 'nombre' | 'correo', string>>;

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
    const [tiposIdentificacion, setTiposIdentificacion] = useState<TipoIdentificacion[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    /**
     * Criterio 5 de la #42: el fallo de la carga vive **en la pantalla**, con un botón que
     * reintenta, y no en un toast. Un toast se va solo y deja una grilla vacía sin
     * explicación, que es exactamente el estado que este mensaje viene a evitar.
     */
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    /** El cliente en edición, o `null` cuando el diálogo es un alta. Decide literales y endpoint. */
    const [editando, setEditando] = useState<Cliente | null>(null);
    const [tipoIdentificacionId, setTipoIdentificacionId] = useState<number | null>(null);
    const [identificacion, setIdentificacion] = useState('');
    const [nombre, setNombre] = useState('');
    const [telefono, setTelefono] = useState('');
    const [correo, setCorreo] = useState('');
    const [direccion, setDireccion] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);
    /** El cliente cuyo historial está abierto (#43), o `null`. */
    const [historialDe, setHistorialDe] = useState<Cliente | null>(null);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('clientes');
    /**
     * Tres capacidades distintas, tres permisos (#41): sin `clientes/modificar` no hay botón
     * de editar y sin `clientes/desactivar` no hay ni estado ni borrado. Esconder el botón es
     * cortesía —la regla la impone la API, que responde 403—, pero ofrecer una acción que va
     * a fallar es peor que no ofrecerla.
     *
     * `soloLectura` sigue colgado de `clientes/registrar`, que es el que habilita el alta.
     */
    const soloLectura = !permisos.tiene('clientes/registrar');
    const puedeModificar = permisos.tiene('clientes/modificar');
    const puedeDesactivar = permisos.tiene('clientes/desactivar');

    const cargar = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setClientes(await clientesService.listar());
        } catch (error) {
            /*
             * La lista se deja **vacía** en vez de conservar la copia vieja: mostrar datos
             * de hace un rato como si fueran los actuales es peor que decir que no se pudo
             * leer. Es la decisión del #34, y acá el criterio 5 pide lo mismo.
             *
             * El mensaje que la API redactó para el usuario (un 4xx, como el 403 de
             * `clientes/consultar`) se muestra tal cual; un 5xx muestra el literal.
             */
            setClientes([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        tiposIdentificacionesService.listar().then(setTiposIdentificacion).catch(() => setTiposIdentificacion([]));
    }, []);

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mostrarError = (error: unknown, respaldo = MENSAJE_ERROR_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
    };

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setEditando(null);
        setTipoIdentificacionId(null);
        setIdentificacion('');
        setNombre('');
        setTelefono('');
        setCorreo('');
        setDireccion('');
        setActivo(true);
        setErrores({});
        setDialogoVisible(true);
    };

    /**
     * Criterio 1: **precarga todos los datos**, no sólo los de la grilla. Los seis campos
     * salen de la fila que ya se tiene —`listar()` devuelve el cliente completo—, así que no
     * hace falta un `obtener()` extra; si algún día la lista se recorta, acá va la relectura.
     *
     * Los opcionales en `null` se precargan como cadena vacía: es lo que el input necesita, y
     * al guardar vuelven a viajar como `''`, que el procedimiento interpreta como «bórralo».
     */
    const abrirEdicion = (cliente: Cliente) => {
        setEditando(cliente);
        setTipoIdentificacionId(cliente.tipoIdentificacionId);
        setIdentificacion(cliente.identificacion);
        setNombre(cliente.nombre);
        setTelefono(cliente.telefono ?? '');
        setCorreo(cliente.correo ?? '');
        setDireccion(cliente.direccion ?? '');
        setActivo(cliente.activo);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
    };

    /**
     * Criterios 2 y 4. El literal de obligatorios es uno solo —el que pide el criterio—
     * y se muestra en cada campo que falta, así el usuario ve cuál es sin leer un resumen.
     */
    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!tipoIdentificacionId) {
            nuevos.tipoIdentificacionId = MENSAJE_CAMPOS_OBLIGATORIOS;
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
        if (!validar() || !tipoIdentificacionId) {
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
                tipoIdentificacionId,
                identificacion: identificacion.trim(),
                nombre: nombre.trim(),
                telefono: telefono.trim() || null,
                correo: correo.trim() || null,
                direccion: direccion.trim() || null,
                activo
            };

            if (editando) {
                /*
                 * Sin `activo`: el estado tiene un solo camino desde este tiquete
                 * —`PATCH /clientes/:id/estado`— y el PATCH general responde 400 si le
                 * llega. El diálogo lo **muestra** en edición pero no lo cambia; para eso
                 * está el botón de la fila.
                 *
                 * Los tres opcionales viajan como cadena vacía y no como `null` cuando el
                 * usuario los borró: `''` es lo que el procedimiento entiende como
                 * «límpialo», mientras `null` significa «no vino, no lo toques».
                 */
                const cambios = {
                    tipoIdentificacionId,
                    identificacion: identificacion.trim(),
                    nombre: nombre.trim(),
                    telefono: telefono.trim(),
                    correo: correo.trim(),
                    direccion: direccion.trim()
                };

                const actualizado = await clientesService.actualizar(editando.id, cambios);
                setClientes((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

                toast.current?.show({ severity: 'success', summary: 'Cliente actualizado', detail: actualizado.nombre, life: 3000 });
            } else {
                const creado = await clientesService.crear(datos);
                setClientes((previos) => [...previos, creado]);

                toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creado.nombre, life: 3000 });
            }

            cerrarDialogo();
        } catch (error) {
            /*
             * Criterio 5 de la #41 contra criterio 5 de la #40: **son dos literales** y el
             * respaldo se elige según si se está editando. Los mensajes de negocio —la
             * identificación repetida— se muestran tal cual en los dos casos.
             */
            mostrarError(error, editando ? MENSAJE_ACTUALIZACION_FALLIDA : MENSAJE_ALTA_FALLIDA);
        } finally {
            setGuardando(false);
        }
    };

    /* --- estado y borrado (criterios 2 y 4 de la #41) --- */

    const cambiarEstado = async (cliente: Cliente) => {
        try {
            const actualizado = await clientesService.cambiarEstado(cliente.id, !cliente.activo);
            setClientes((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

            toast.current?.show({
                severity: 'success',
                summary: actualizado.activo ? 'Cliente activado' : 'Cliente desactivado',
                detail: actualizado.nombre,
                life: 3000
            });
        } catch (error) {
            mostrarError(error, MENSAJE_ESTADO_FALLIDO);
        }
    };

    /**
     * Criterio 2: la confirmación va con el **literal exacto**, y en los dos sentidos. El
     * criterio dice «cuando cambia el estado», no «cuando lo desactiva», así que activar
     * también pregunta — es la diferencia con la #36, donde sólo la desactivación advertía.
     *
     * Todo el trabajo va dentro de `accept`: cancelar no dispara nada, ni una lectura.
     *
     * La aclaración de §2.d va en una segunda línea, aparte, para que el literal del
     * criterio quede completo y buscable: desactivar no borra el historial.
     */
    const confirmarCambioDeEstado = (cliente: Cliente) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_DE_ESTADO}</span>
                    {cliente.activo && <small className="text-500">{DETALLE_CAMBIO_DE_ESTADO}</small>}
                </div>
            ),
            header: cliente.activo ? 'Desactivar cliente' : 'Activar cliente',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: cliente.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            acceptClassName: cliente.activo ? 'p-button-danger' : undefined,
            accept: () => cambiarEstado(cliente)
        });
    };

    const confirmarEliminar = (cliente: Cliente) => {
        confirmDialog({
            message: `¿Eliminar el cliente "${cliente.nombre}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await clientesService.eliminar(cliente.id);
                    setClientes((previos) => previos.filter((item) => item.id !== cliente.id));
                    toast.current?.show({ severity: 'success', summary: 'Cliente eliminado', detail: cliente.nombre, life: 3000 });
                } catch (error) {
                    /*
                     * Criterio 4: el rechazo trae el literal **y** qué hay asociado —lo
                     * cuenta `sp_Clientes_Eliminar` sobre las siete tablas, que ya lo
                     * calcula para decidir—, y la alternativa se ofrece en el mismo diálogo
                     * donde se da la noticia, no en un toast que sólo dice que no se pudo.
                     *
                     * Sólo si el cliente está activo: ofrecer desactivar uno que ya está
                     * inactivo no lleva a ninguna parte.
                     */
                    const detalle = detalleDelFallo(error, MENSAJE_BORRADO_FALLIDO);

                    if (cliente.activo && puedeDesactivar) {
                        confirmDialog({
                            message: `${detalle} ¿Desea desactivarlo? Su historial se conserva y deja de ofrecerse para operaciones nuevas.`,
                            header: 'No se puede eliminar',
                            icon: 'pi pi-info-circle',
                            /*
                             * Sin tope de ancho PrimeReact estira el diálogo a toda la
                             * ventana, porque este mensaje es largo —trae el conteo de las
                             * siete tablas— y no hay un `style` por defecto que lo limite.
                             * El otro `confirmDialog` de la pantalla se ve angosto sólo
                             * porque su texto es corto.
                             */
                            style: { maxWidth: '32rem' },
                            acceptLabel: 'Desactivar',
                            rejectLabel: 'Cerrar',
                            accept: () => cambiarEstado(cliente)
                        });
                        return;
                    }

                    mostrarError(error, MENSAJE_BORRADO_FALLIDO);
                }
            }
        });
    };

    /* --- render --- */

    const nombreTipo = (id: number) => tiposIdentificacion.find((tipo) => tipo.id === id)?.nombre ?? `Tipo #${id}`;
    const columnaTipo = (cliente: Cliente) => <Tag value={nombreTipo(cliente.tipoIdentificacionId)} severity="info" />;

    const columnaOpcional = (valor: string | null) => (valor ? <span>{valor}</span> : <span className="text-500">—</span>);

    const columnaEstado = (cliente: Cliente) => <Tag value={cliente.activo ? 'Activo' : 'Inactivo'} severity={cliente.activo ? 'success' : 'danger'} />;

    /**
     * Editar, activar/desactivar y eliminar. Acá **no** hay excepción de «no sobre uno
     * mismo» como en roles (#36) y usuarios (#33): un cliente no tiene sesión, así que
     * desactivarlo no puede dejar a nadie afuera del sistema.
     *
     * El botón de editar aparece igual sin `clientes/modificar`, pero como lupa: ver los
     * datos completos es parte de `clientes/consultar`, y el diálogo queda de sólo lectura.
     */
    const columnaAcciones = (cliente: Cliente) => (
        <div className="flex gap-2 justify-content-end">
            {/*
              * Historial (#43). Sin condición de permiso acá: qué pestañas se ven lo decide
              * el propio diálogo con el permiso de cada módulo, y si no puede ver ninguna lo
              * dice. Esconder el botón obligaría a repetir esa cuenta en dos lugares.
              */}
            <Button icon="pi pi-history" rounded text severity="secondary" tooltip="Historial" tooltipOptions={{ position: 'top' }} onClick={() => setHistorialDe(cliente)} />
            <Button
                icon={puedeModificar ? 'pi pi-pencil' : 'pi pi-eye'}
                rounded
                text
                tooltip={puedeModificar ? 'Editar' : 'Ver'}
                tooltipOptions={{ position: 'top' }}
                onClick={() => abrirEdicion(cliente)}
            />
            {puedeDesactivar && (
                <Button
                    icon={cliente.activo ? 'pi pi-ban' : 'pi pi-check-circle'}
                    rounded
                    text
                    severity={cliente.activo ? 'warning' : 'success'}
                    tooltip={cliente.activo ? 'Desactivar' : 'Activar'}
                    tooltipOptions={{ position: 'top' }}
                    onClick={() => confirmarCambioDeEstado(cliente)}
                />
            )}
            {puedeDesactivar && (
                <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(cliente)} />
            )}
        </div>
    );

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

    /**
     * Los **tres** estados vacíos del criterio 4, que no son el mismo (§2.b del documento):
     * en `/usuarios` y `/roles` el `emptyMessage` es único, así que buscar `zzz` ahí muestra
     * 'No hay usuarios cargados.' — engañoso, y es la misma línea que ésta. Esta pantalla
     * nace sin el problema.
     *
     * El orden importa: el fallo de la carga gana, porque con la lista vacía por un error
     * decir 'no hay clientes' sería mentira.
     */
    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_CLIENTES;

    /**
     * En edición sin `clientes/modificar` el diálogo es una vista: no hay botón de guardar y
     * los campos van deshabilitados. Es el mismo diálogo, no una pantalla aparte, porque
     * precargar todos los datos es lo que pide el criterio 1 y verlos es `clientes/consultar`.
     */
    const soloVer = Boolean(editando) && !puedeModificar;

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label={soloVer ? 'Cerrar' : 'Cancelar'} severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            {!soloVer && <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />}
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />
                    <HistorialDelCliente cliente={historialDe} onHide={() => setHistorialDe(null)} />

                    {/*
                      * Criterio 5 de la #42: el mensaje en la pantalla, con qué reintentar.
                      * Mientras esté, la grilla queda vacía y lo dice — el `emptyMessage`
                      * cambia a 'No se pudo leer la lista de clientes.'
                      */}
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
                        value={clientes}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['nombre', 'identificacion', 'telefono', 'correo']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                    >
                        <Column field="tipoIdentificacionId" header="Tipo de identificación" body={columnaTipo} sortable style={{ width: '12rem' }} />
                        <Column field="identificacion" header="Identificación" sortable style={{ width: '11rem' }} />
                        <Column field="nombre" header="Nombre o razón social" sortable />
                        <Column field="telefono" header="Teléfono" body={(cliente: Cliente) => columnaOpcional(cliente.telefono)} sortable style={{ width: '10rem' }} />
                        <Column field="correo" header="Correo" body={(cliente: Cliente) => columnaOpcional(cliente.correo)} sortable />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '13rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header={editando ? 'Editar cliente' : 'Nuevo cliente'} footer={pieDelDialogo} modal style={{ width: '44rem' }} breakpoints={{ '960px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            {/*
                              * La etiqueta va acentuada y el valor no: el CHECK de la tabla
                              * sólo acepta 'Fisico' y 'Juridico'. Las dos mitades de esa
                              * traducción viven juntas en `data/clientes.ts`.
                              */}
                            <div className="field col-12 md:col-4">
                                <label htmlFor="tipoIdentificacionId">Tipo de identificación *</label>
                                <Dropdown
                                    inputId="tipoIdentificacionId"
                                    value={tipoIdentificacionId}
                                    options={tiposIdentificacion.filter((tipo) => tipo.activo || tipo.id === editando?.tipoIdentificacionId)}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    placeholder="Seleccione"
                                    onChange={(e) => setTipoIdentificacionId(e.value as number)}
                                    disabled={soloVer}
                                    className={classNames('w-full', { 'p-invalid': errores.tipoIdentificacionId })}
                                />
                                {errores.tipoIdentificacionId && <small className="p-error block mt-1">{errores.tipoIdentificacionId}</small>}
                            </div>

                            <div className="field col-12 md:col-8">
                                <label htmlFor="identificacion">Identificación *</label>
                                <InputText
                                    id="identificacion"
                                    value={identificacion}
                                    maxLength={20}
                                    onChange={(e) => setIdentificacion(e.target.value)}
                                    disabled={soloVer}
                                    className={classNames('w-full', { 'p-invalid': errores.identificacion })}
                                    autoFocus
                                />
                                {errores.identificacion && <small className="p-error block mt-1">{errores.identificacion}</small>}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="nombre">Nombre o razón social *</label>
                                <InputText id="nombre" value={nombre} maxLength={150} onChange={(e) => setNombre(e.target.value)}
                                    disabled={soloVer} className={classNames('w-full', { 'p-invalid': errores.nombre })} />
                                {errores.nombre && <small className="p-error block mt-1">{errores.nombre}</small>}
                            </div>

                            <div className="field col-12 md:col-5">
                                <label htmlFor="telefono">Teléfono</label>
                                <InputText id="telefono" value={telefono} maxLength={20} onChange={(e) => setTelefono(e.target.value)}
                                    disabled={soloVer} className="w-full" />
                            </div>

                            <div className="field col-12 md:col-7">
                                <label htmlFor="correo">Correo</label>
                                <InputText id="correo" value={correo} maxLength={100} onChange={(e) => setCorreo(e.target.value)}
                                    disabled={soloVer} className={classNames('w-full', { 'p-invalid': errores.correo })} />
                                {errores.correo && <small className="p-error block mt-1">{errores.correo}</small>}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="direccion">Dirección</label>
                                <InputText id="direccion" value={direccion} maxLength={200} onChange={(e) => setDireccion(e.target.value)}
                                    disabled={soloVer} className="w-full" />
                            </div>

                            {/*
                              * En el alta el estado se elige acá (#40). En **edición** se
                              * muestra pero no se cambia: desde la #41 el estado va por
                              * `PATCH /clientes/:id/estado` y el PATCH general responde 400
                              * si le llega `activo`. Un solo camino, y el de la grilla es
                              * el que pide la confirmación del criterio 2.
                              */}
                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <InputSwitch checked={activo} disabled={Boolean(editando)} onChange={(e) => setActivo(e.value as boolean)} />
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

export default ClientesPage;
