'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { FilterMatchMode } from 'primereact/api';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CambiosDePuestoEmpleado, PuestoEmpleado, PuestoEmpleadoNuevo } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import { ErrorDeNegocio, ErrorHttp, puestosEmpleadosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(error: unknown, respaldo: string): string {
    if (error instanceof ErrorHttp) return error.estado < 500 ? error.message : respaldo;
    return error instanceof ErrorDeNegocio ? error.message : respaldo;
}

const PuestosEmpleadosPage = () => {
    const [puestos, setPuestos] = useState<PuestoEmpleado[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorCarga, setErrorCarga] = useState<string | null>(null);
    const [dialogo, setDialogo] = useState(false);
    const [editando, setEditando] = useState<PuestoEmpleado | null>(null);
    const [codigo, setCodigo] = useState('');
    const [nombre, setNombre] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<{ codigo?: string; nombre?: string }>({});
    const [guardando, setGuardando] = useState(false);
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('empleados');
    const puedeEscribir = permisos.tiene('empleados/registrar') || permisos.tiene('empleados/modificar');
    const puedeRegistrar = permisos.tiene('empleados/registrar');
    const puedeDesactivar = permisos.tiene('empleados/desactivar');

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            setPuestos(await puestosEmpleadosService.listar());
            setErrorCarga(null);
        } catch (error) {
            setPuestos([]);
            setErrorCarga(detalleDelFallo(error, 'No se pudieron cargar los puestos.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { void cargar(); }, [cargar]);

    const abrirNuevo = () => {
        setEditando(null);
        setCodigo('');
        setNombre('');
        setActivo(true);
        setErrores({});
        setDialogo(true);
    };

    const abrirEdicion = (puesto: PuestoEmpleado) => {
        setEditando(puesto);
        setCodigo(puesto.codigo);
        setNombre(puesto.nombre);
        setActivo(puesto.activo);
        setErrores({});
        setDialogo(true);
    };

    const guardar = async () => {
        const nuevosErrores = {
            codigo: !codigo.trim() ? 'Debe ingresar el código.' : undefined,
            nombre: !nombre.trim() ? 'Debe ingresar el nombre.' : undefined
        };
        setErrores(nuevosErrores);
        if (nuevosErrores.codigo || nuevosErrores.nombre) return;

        setGuardando(true);
        try {
            if (editando) {
                const cambios: CambiosDePuestoEmpleado = { codigo: codigo.trim(), nombre: nombre.trim(), activo: editando.activo };
                const actualizado = await puestosEmpleadosService.actualizar(editando.id, cambios);
                setPuestos((actuales) => actuales.map((item) => item.id === actualizado.id ? actualizado : item));
            } else {
                const datos: PuestoEmpleadoNuevo = { codigo: codigo.trim(), nombre: nombre.trim(), activo };
                const creado = await puestosEmpleadosService.crear(datos);
                setPuestos((actuales) => [...actuales, creado]);
            }
            setDialogo(false);
            toast.current?.show({ severity: 'success', summary: editando ? 'Puesto actualizado' : 'Puesto creado', detail: nombre.trim(), life: 3000 });
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo guardar el puesto.'), life: 4000 });
        } finally {
            setGuardando(false);
        }
    };

    const cambiarEstado = async (puesto: PuestoEmpleado) => {
        try {
            const actualizado = await puestosEmpleadosService.cambiarEstado(puesto.id, !puesto.activo);
            setPuestos((actuales) => actuales.map((item) => item.id === actualizado.id ? actualizado : item));
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo cambiar el estado.'), life: 4000 });
        }
    };

    const confirmarEstado = (puesto: PuestoEmpleado) => confirmDialog({
        message: `¿${puesto.activo ? 'Desactivar' : 'Activar'} el puesto "${puesto.nombre}"?`,
        header: 'Cambiar estado',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: puesto.activo ? 'Desactivar' : 'Activar',
        rejectLabel: 'Cancelar',
        acceptClassName: puesto.activo ? 'p-button-danger' : undefined,
        accept: () => cambiarEstado(puesto)
    });

    const eliminar = (puesto: PuestoEmpleado) => confirmDialog({
        message: `¿Eliminar "${puesto.nombre}"? Esta acción no se puede deshacer.`,
        header: 'Confirmar eliminación',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Eliminar',
        rejectLabel: 'Cancelar',
        acceptClassName: 'p-button-danger',
        accept: async () => {
            try {
                await puestosEmpleadosService.eliminar(puesto.id);
                setPuestos((actuales) => actuales.filter((item) => item.id !== puesto.id));
                toast.current?.show({ severity: 'success', summary: 'Puesto eliminado', detail: puesto.nombre, life: 3000 });
            } catch (error) {
                const detalle = detalleDelFallo(error, 'No se pudo eliminar el puesto.');
                if (puesto.activo && puedeDesactivar) {
                    confirmDialog({
                        message: `${detalle} ¿Desea desactivarlo?`,
                        header: 'No se puede eliminar',
                        acceptLabel: 'Desactivar',
                        rejectLabel: 'Cerrar',
                        accept: () => cambiarEstado(puesto)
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
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />
                    <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3 mb-4">
                        <div className="flex align-items-center gap-2">
                            <h5 className="m-0">Puestos de empleados</h5>
                            {!puedeEscribir && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
                        </div>
                        <div className="flex gap-2">
                            <span className="p-input-icon-left"><i className="pi pi-search" /><InputText value={filtro} onChange={(event) => setFiltro(event.target.value)} placeholder="Buscar..." /></span>
                            {puedeRegistrar && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevo} />}
                        </div>
                    </div>
                    {errorCarga && <Message severity="error" className="w-full mb-3" text={errorCarga} />}
                    <DataTable value={puestos} loading={cargando || permisos.cargando} dataKey="id" filters={filtros} globalFilterFields={['codigo', 'nombre']} paginator rows={10} rowsPerPageOptions={[10, 25, 50]} emptyMessage={filtro ? 'No se encontraron puestos.' : 'No hay puestos registrados.'} responsiveLayout="scroll">
                        <Column field="codigo" header="Código" sortable />
                        <Column field="nombre" header="Nombre" sortable />
                        <Column header="Estado" body={(puesto: PuestoEmpleado) => <Tag value={puesto.activo ? 'Activo' : 'Inactivo'} severity={puesto.activo ? 'success' : 'danger'} />} />
                        <Column body={(puesto: PuestoEmpleado) => <div className="flex gap-2 justify-content-end">
                            <Button icon={puedeEscribir ? 'pi pi-pencil' : 'pi pi-eye'} rounded text tooltip={puedeEscribir ? 'Editar' : 'Ver'} onClick={() => abrirEdicion(puesto)} />
                            {puedeDesactivar && <Button icon={puesto.activo ? 'pi pi-ban' : 'pi pi-check-circle'} rounded text severity={puesto.activo ? 'warning' : 'success'} tooltip={puesto.activo ? 'Desactivar' : 'Activar'} onClick={() => confirmarEstado(puesto)} />}
                            {puedeDesactivar && <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" onClick={() => eliminar(puesto)} />}
                        </div>} style={{ width: '12rem' }} />
                    </DataTable>
                    <Dialog visible={dialogo} onHide={() => setDialogo(false)} header={`${editando ? 'Editar' : 'Nuevo'} puesto`} modal footer={<div className="flex justify-content-end gap-2"><Button label="Cancelar" severity="secondary" outlined onClick={() => setDialogo(false)} /><Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} /></div>} style={{ width: '32rem' }} breakpoints={{ '640px': '95vw' }} draggable={false}>
                        <div className="field">
                            <label htmlFor="codigo">Código *</label>
                            <InputText id="codigo" value={codigo} maxLength={30} disabled={soloLectura} onChange={(event) => setCodigo(event.target.value)} className={classNames('w-full', { 'p-invalid': errores.codigo })} autoFocus />
                            {errores.codigo && <small className="p-error">{errores.codigo}</small>}
                        </div>
                        <div className="field">
                            <label htmlFor="nombre">Nombre *</label>
                            <InputText id="nombre" value={nombre} maxLength={100} disabled={soloLectura} onChange={(event) => setNombre(event.target.value)} className={classNames('w-full', { 'p-invalid': errores.nombre })} />
                            {errores.nombre && <small className="p-error">{errores.nombre}</small>}
                        </div>
                        {!editando && <div className="flex align-items-center gap-2"><InputSwitch checked={activo} onChange={(event) => setActivo(event.value)} /><span>{activo ? 'Activo' : 'Inactivo'}</span></div>}
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default PuestosEmpleadosPage;
