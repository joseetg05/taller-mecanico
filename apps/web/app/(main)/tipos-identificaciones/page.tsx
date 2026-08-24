'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { FilterMatchMode } from 'primereact/api';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { TipoIdentificacion, TipoIdentificacionNuevo } from '@/types';
import { ErrorDeNegocio, ErrorHttp, tiposIdentificacionesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { MENSAJE_NOMBRE_TIPO_REQUERIDO } from '../../../data/tipos-identificaciones';

const detalle = (error: unknown): string => error instanceof ErrorHttp || error instanceof ErrorDeNegocio ? error.message : 'No se pudo completar la operación.';

export default function TiposIdentificacionesPage() {
    const [tipos, setTipos] = useState<TipoIdentificacion[]>([]);
    const [filtro, setFiltro] = useState('');
    const [cargando, setCargando] = useState(true);
    const [dialogo, setDialogo] = useState(false);
    const [editando, setEditando] = useState<TipoIdentificacion | null>(null);
    const [codigo, setCodigo] = useState('');
    const [nombre, setNombre] = useState('');
    const [activo, setActivo] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [errorNombre, setErrorNombre] = useState<string | null>(null);
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('catalogos');
    const puedeRegistrar = permisos.tiene('catalogos/registrar');
    const puedeDesactivar = permisos.tiene('catalogos/desactivar');

    const cargar = async () => {
        setCargando(true);
        try {
            setTipos(await tiposIdentificacionesService.listar());
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle(error), life: 4000 });
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => { cargar(); }, []);

    const filtros = useMemo(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const abrirNuevo = () => {
        setEditando(null); setCodigo(''); setNombre(''); setActivo(true); setErrorNombre(null); setDialogo(true);
    };

    const abrirEdicion = (tipo: TipoIdentificacion) => {
        setEditando(tipo); setCodigo(tipo.codigo); setNombre(tipo.nombre); setActivo(tipo.activo); setErrorNombre(null); setDialogo(true);
    };

    const guardar = async () => {
        if (!nombre.trim()) { setErrorNombre(MENSAJE_NOMBRE_TIPO_REQUERIDO); return; }
        setGuardando(true);
        try {
            if (editando) {
                const actualizado = await tiposIdentificacionesService.actualizar(editando.id, { codigo: codigo.trim(), nombre: nombre.trim() });
                setTipos((previos) => previos.map((tipo) => tipo.id === actualizado.id ? actualizado : tipo));
            } else {
                const nuevo: TipoIdentificacionNuevo = { codigo: codigo.trim(), nombre: nombre.trim(), activo };
                const creado = await tiposIdentificacionesService.crear(nuevo);
                setTipos((previos) => [...previos, creado]);
            }
            setDialogo(false);
            toast.current?.show({ severity: 'success', summary: 'Guardado correctamente', life: 3000 });
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle(error), life: 4000 });
        } finally { setGuardando(false); }
    };

    const cambiarEstado = async (tipo: TipoIdentificacion) => {
        try {
            const actualizado = await tiposIdentificacionesService.cambiarEstado(tipo.id, !tipo.activo);
            setTipos((previos) => previos.map((item) => item.id === actualizado.id ? actualizado : item));
        } catch (error) { toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle(error), life: 4000 }); }
    };

    const eliminar = (tipo: TipoIdentificacion) => confirmDialog({
        message: `¿Eliminar "${tipo.nombre}"?`, header: 'Confirmar eliminación', icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Eliminar', rejectLabel: 'Cancelar', acceptClassName: 'p-button-danger',
        accept: async () => {
            try { await tiposIdentificacionesService.eliminar(tipo.id); setTipos((previos) => previos.filter((item) => item.id !== tipo.id)); }
            catch (error) { toast.current?.show({ severity: 'error', summary: 'No se puede eliminar', detail: detalle(error), life: 4000 }); }
        }
    });

    return <div className="grid"><div className="col-12"><div className="card">
        <Toast ref={toast} /><ConfirmDialog />
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3 mb-3">
            <h5 className="m-0">Tipos de identificación</h5>
            <div className="flex gap-2"><span className="p-input-icon-left"><i className="pi pi-search" /><InputText value={filtro} onChange={(event) => setFiltro(event.target.value)} placeholder="Buscar..." /></span>
                {puedeRegistrar && <Button label="Nuevo" icon="pi pi-plus" onClick={abrirNuevo} />}</div>
        </div>
        <DataTable value={tipos} loading={cargando || permisos.cargando} dataKey="id" filters={filtros} globalFilterFields={['codigo', 'nombre']} paginator rows={10} emptyMessage="No hay tipos de identificación.">
            <Column field="codigo" header="Código" sortable />
            <Column field="nombre" header="Nombre" sortable />
            <Column header="Estado" body={(tipo: TipoIdentificacion) => <Tag value={tipo.activo ? 'Activo' : 'Inactivo'} severity={tipo.activo ? 'success' : 'danger'} />} />
            <Column header="Acciones" body={(tipo: TipoIdentificacion) => <div className="flex gap-2"><Button icon="pi pi-pencil" text rounded onClick={() => abrirEdicion(tipo)} disabled={!puedeRegistrar} /><Button icon={tipo.activo ? 'pi pi-ban' : 'pi pi-check'} text rounded severity="warning" onClick={() => cambiarEstado(tipo)} disabled={!puedeDesactivar} /><Button icon="pi pi-trash" text rounded severity="danger" onClick={() => eliminar(tipo)} disabled={!puedeDesactivar} /></div>} />
        </DataTable>
        <Dialog visible={dialogo} onHide={() => setDialogo(false)} header={editando ? 'Editar tipo de identificación' : 'Nuevo tipo de identificación'} footer={<div className="flex justify-content-end gap-2"><Button label="Cancelar" severity="secondary" onClick={() => setDialogo(false)} /><Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} /></div>} modal style={{ width: '34rem' }}>
            <div className="field"><label htmlFor="codigo">Código *</label><InputText id="codigo" value={codigo} onChange={(event) => setCodigo(event.target.value)} maxLength={30} className="w-full" /></div>
            <div className="field"><label htmlFor="nombre">Nombre *</label><InputText id="nombre" value={nombre} onChange={(event) => setNombre(event.target.value)} maxLength={100} className={classNames('w-full', { 'p-invalid': errorNombre })} />{errorNombre && <small className="p-error">{errorNombre}</small>}</div>
            {!editando && <div className="field flex align-items-center gap-2"><InputSwitch inputId="activo" checked={activo} onChange={(event) => setActivo(event.value)} /><label htmlFor="activo">Activo</label></div>}
        </Dialog>
    </div></div></div>;
}
