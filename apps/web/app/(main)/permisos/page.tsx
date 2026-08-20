'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTablePageEvent, DataTableSortEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { ConsultaPermisos, Permiso, PermisoNuevo } from '@/types';
import { MENSAJE_CAMPOS_OBLIGATORIOS, MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import { ErrorDeNegocio, permisosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

type Errores = Partial<Record<'nombre' | 'modulo', string>>;

/** Mensaje único de campos obligatorios: es el que exige el criterio de aceptación. */
// El literal compartido (#40): no se vuelve a redactar en cada pantalla.
const OBLIGATORIO = MENSAJE_CAMPOS_OBLIGATORIOS;

const TAMANIO_INICIAL = 10;

/** El SP entiende `campo` y `campo_desc`; la grilla manda 1 o -1. */
const CAMPOS_ORDENABLES: Record<string, string> = { nombre: 'nombre', modulo: 'modulo', activo: 'estado' };

const ordenParaLaApi = (campo: string | undefined, direccion: number | undefined | null): string | undefined => {
    const base = campo ? CAMPOS_ORDENABLES[campo] : undefined;

    if (!base) {
        return undefined;
    }

    return direccion === -1 ? `${base}_desc` : base;
};

const PermisosPage = () => {
    const [permisos, setPermisos] = useState<Permiso[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);

    // La grilla es lazy: búsqueda, orden y paginación las resuelve la base.
    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(TAMANIO_INICIAL);
    const [campoOrden, setCampoOrden] = useState<string | undefined>('modulo');
    const [direccionOrden, setDireccionOrden] = useState<1 | -1>(1);
    const [filtro, setFiltro] = useState('');
    const [busqueda, setBusqueda] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<Permiso | null>(null);
    const [nombre, setNombre] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [modulo, setModulo] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisosDeLaPantalla = usePermisos('permisos');
    const soloLectura = !permisosDeLaPantalla.puedeEditar;

    const mostrarError = (error: unknown) => {
        const detalle = error instanceof ErrorDeNegocio ? error.message : MENSAJE_ERROR_INESPERADO;
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 5000 });
    };

    const cargar = useCallback(async () => {
        setCargando(true);

        const consulta: ConsultaPermisos = {
            busqueda: busqueda || undefined,
            pagina: Math.floor(primeraFila / tamanioPagina) + 1,
            tamanioPagina,
            orden: ordenParaLaApi(campoOrden, direccionOrden)
        };

        try {
            const pagina = await permisosService.listar(consulta);
            setPermisos(pagina.items);
            setTotal(pagina.total);
        } catch (error) {
            mostrarError(error);
        } finally {
            setCargando(false);
        }
    }, [busqueda, primeraFila, tamanioPagina, campoOrden, direccionOrden]);

    useEffect(() => {
        cargar();
    }, [cargar]);

    // La búsqueda espera a que la persona deje de escribir antes de pegarle a la API.
    useEffect(() => {
        const temporizador = setTimeout(() => {
            setBusqueda(filtro.trim());
            setPrimeraFila(0);
        }, 350);

        return () => clearTimeout(temporizador);
    }, [filtro]);

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setEditando(null);
        setNombre('');
        setDescripcion('');
        setModulo('');
        setActivo(true);
        setErrores({});
        setDialogoVisible(true);
    };

    const abrirEdicion = (permiso: Permiso) => {
        setEditando(permiso);
        setNombre(permiso.nombre);
        setDescripcion(permiso.descripcion ?? '');
        setModulo(permiso.modulo ?? '');
        setActivo(permiso.activo);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
    };

    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!nombre.trim()) {
            nuevos.nombre = OBLIGATORIO;
        }

        if (!modulo.trim()) {
            nuevos.modulo = OBLIGATORIO;
        }

        setErrores(nuevos);

        if (Object.keys(nuevos).length > 0) {
            toast.current?.show({ severity: 'warn', summary: 'Datos incompletos', detail: OBLIGATORIO, life: 4000 });
        }

        return Object.keys(nuevos).length === 0;
    };

    const guardar = async () => {
        if (!validar()) {
            return;
        }

        setGuardando(true);

        // Campo por campo: esparcir el permiso arrastraría el `id` y la API lo rechaza.
        const datos: PermisoNuevo = {
            nombre: nombre.trim(),
            descripcion: descripcion.trim(),
            modulo: modulo.trim(),
            activo
        };

        try {
            if (editando) {
                await permisosService.actualizar(editando.id, datos);
            } else {
                await permisosService.crear(datos);
            }

            toast.current?.show({
                severity: 'success',
                summary: editando ? 'Permiso actualizado' : 'Permiso creado',
                detail: datos.nombre,
                life: 3000
            });

            cerrarDialogo();
            await cargar();
        } catch (error) {
            mostrarError(error);
        } finally {
            setGuardando(false);
        }
    };

    /** Alternativa al borrado cuando el permiso ya está asignado a un rol. */
    const desactivar = async (permiso: Permiso) => {
        try {
            await permisosService.actualizar(permiso.id, { activo: false });
            toast.current?.show({ severity: 'success', summary: 'Permiso desactivado', detail: permiso.nombre, life: 3000 });
            await cargar();
        } catch (error) {
            mostrarError(error);
        }
    };

    const ofrecerDesactivar = (permiso: Permiso, motivo: string) => {
        confirmDialog({
            message: `${motivo} ¿Desea desactivarlo en su lugar?`,
            header: 'No se puede eliminar',
            icon: 'pi pi-info-circle',
            acceptLabel: 'Desactivar',
            rejectLabel: 'Cancelar',
            accept: () => desactivar(permiso)
        });
    };

    const confirmarEliminar = (permiso: Permiso) => {
        confirmDialog({
            message: `¿Eliminar el permiso "${permiso.nombre}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await permisosService.eliminar(permiso.id);
                    toast.current?.show({ severity: 'success', summary: 'Permiso eliminado', detail: permiso.nombre, life: 3000 });
                    await cargar();
                } catch (error) {
                    // Está asignado a un rol: se muestra el mensaje y se ofrece desactivarlo.
                    if (error instanceof ErrorDeNegocio && error.message.startsWith('No se puede eliminar')) {
                        mostrarError(error);

                        if (permiso.activo) {
                            ofrecerDesactivar(permiso, error.message);
                        }

                        return;
                    }

                    mostrarError(error);
                }
            }
        });
    };

    /* --- render --- */

    const alPaginar = (evento: DataTablePageEvent) => {
        setPrimeraFila(evento.first);
        setTamanioPagina(evento.rows);
    };

    const alOrdenar = (evento: DataTableSortEvent) => {
        setCampoOrden(evento.sortField || undefined);
        setDireccionOrden(evento.sortOrder === -1 ? -1 : 1);
        setPrimeraFila(0);
    };

    const columnaModulo = (permiso: Permiso) => <Tag value={permiso.modulo} severity="info" />;

    const columnaEstado = (permiso: Permiso) => <Tag value={permiso.activo ? 'Activo' : 'Inactivo'} severity={permiso.activo ? 'success' : 'danger'} />;

    const columnaAcciones = (permiso: Permiso) => (
        <div className="flex gap-2 justify-content-end">
            <Button icon={soloLectura ? 'pi pi-eye' : 'pi pi-pencil'} rounded text tooltip={soloLectura ? 'Ver' : 'Editar'} tooltipOptions={{ position: 'top' }} onClick={() => abrirEdicion(permiso)} />
            {!soloLectura && <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(permiso)} />}
        </div>
    );

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Catálogo de permisos</h5>
                {soloLectura && !permisosDeLaPantalla.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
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
            <Button label={soloLectura ? 'Cerrar' : 'Cancelar'} severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            {!soloLectura && <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />}
        </div>
    );

    const tituloDelDialogo = soloLectura ? 'Detalle del permiso' : editando ? 'Editar permiso' : 'Nuevo permiso';
    const obligatorio = soloLectura ? '' : ' *';

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    <DataTable
                        value={permisos}
                        loading={cargando || permisosDeLaPantalla.cargando}
                        dataKey="id"
                        header={encabezado}
                        lazy
                        paginator
                        first={primeraFila}
                        rows={tamanioPagina}
                        totalRecords={total}
                        onPage={alPaginar}
                        onSort={alOrdenar}
                        sortField={campoOrden}
                        sortOrder={direccionOrden}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage="No hay permisos que coincidan con la búsqueda."
                        responsiveLayout="scroll"
                    >
                        <Column field="nombre" header="Permiso" sortable style={{ width: '18rem' }} />
                        <Column field="descripcion" header="Descripción" />
                        <Column field="modulo" header="Módulo" sortable body={columnaModulo} style={{ width: '12rem' }} />
                        <Column field="activo" header="Estado" sortable body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '8rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header={tituloDelDialogo} footer={pieDelDialogo} modal style={{ width: '38rem' }} breakpoints={{ '640px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            <div className="field col-12 md:col-7">
                                <label htmlFor="nombre">Nombre{obligatorio}</label>
                                <InputText
                                    id="nombre"
                                    value={nombre}
                                    onChange={(e) => setNombre(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errores.nombre })}
                                    placeholder="modulo/accion"
                                    disabled={soloLectura}
                                    autoFocus
                                />
                                {errores.nombre && <small className="p-error block mt-1">{errores.nombre}</small>}
                            </div>

                            <div className="field col-12 md:col-5">
                                <label htmlFor="modulo">Módulo{obligatorio}</label>
                                <InputText id="modulo" value={modulo} onChange={(e) => setModulo(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.modulo })} disabled={soloLectura} />
                                {errores.modulo && <small className="p-error block mt-1">{errores.modulo}</small>}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="descripcion">Descripción</label>
                                <InputText id="descripcion" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="w-full" disabled={soloLectura} />
                            </div>

                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <InputSwitch checked={activo} onChange={(e) => setActivo(e.value as boolean)} disabled={soloLectura} />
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

export default PermisosPage;
