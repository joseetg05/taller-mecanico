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
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { CategoriaProducto, CategoriaProductoNuevo, CambiosDeCategoriaProducto, UnidadMedida, UnidadMedidaNueva, CambiosDeUnidadMedida } from '@/types';
import { ErrorDeNegocio, ErrorHttp, categoriasProductosService, unidadesMedidaService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(error: unknown, respaldo: string): string {
    if (error instanceof ErrorHttp) return error.estado < 500 ? error.message : respaldo;
    return error instanceof ErrorDeNegocio ? error.message : respaldo;
}

/* ============================================================
   PESTAÑA: CATEGORÍAS DE PRODUCTOS
   ============================================================ */

const CategoriasPanel = () => {
    const [categorias, setCategorias] = useState<CategoriaProducto[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorCarga, setErrorCarga] = useState<string | null>(null);
    const [dialogo, setDialogo] = useState(false);
    const [editando, setEditando] = useState<CategoriaProducto | null>(null);
    const [nombre, setNombre] = useState('');
    const [activo, setActivo] = useState(true);
    const [errorNombre, setErrorNombre] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('productos');
    const puedeEscribir = permisos.tiene('productos/registrar') || permisos.tiene('productos/modificar');
    const puedeRegistrar = permisos.tiene('productos/registrar');
    const puedeDesactivar = permisos.tiene('productos/desactivar');

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            setCategorias(await categoriasProductosService.listar());
            setErrorCarga(null);
        } catch (error) {
            setCategorias([]);
            setErrorCarga(detalleDelFallo(error, 'No se pudieron cargar las categorías.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { void cargar(); }, [cargar]);

    const abrirNuevo = () => {
        setEditando(null);
        setNombre('');
        setActivo(true);
        setErrorNombre(null);
        setDialogo(true);
    };

    const abrirEdicion = (cat: CategoriaProducto) => {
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
                const cambios: CambiosDeCategoriaProducto = { nombre: nombre.trim(), activo };
                const actualizado = await categoriasProductosService.actualizar(editando.id, cambios);
                setCategorias((prev) => prev.map((c) => c.id === actualizado.id ? actualizado : c));
            } else {
                const datos: CategoriaProductoNuevo = { nombre: nombre.trim(), activo };
                const creado = await categoriasProductosService.crear(datos);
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

    const cambiarEstado = async (cat: CategoriaProducto) => {
        try {
            const actualizado = await categoriasProductosService.cambiarEstado(cat.id, !cat.activo);
            setCategorias((prev) => prev.map((c) => c.id === actualizado.id ? actualizado : c));
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo cambiar el estado.'), life: 4000 });
        }
    };

    const confirmarEstado = (cat: CategoriaProducto) => confirmDialog({
        message: `¿${cat.activo ? 'Desactivar' : 'Activar'} la categoría "${cat.nombre}"?`,
        header: 'Cambiar estado',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: cat.activo ? 'Desactivar' : 'Activar',
        rejectLabel: 'Cancelar',
        acceptClassName: cat.activo ? 'p-button-danger' : undefined,
        accept: () => cambiarEstado(cat)
    });

    const eliminar = (cat: CategoriaProducto) => confirmDialog({
        message: `¿Eliminar "${cat.nombre}"? Esta acción no se puede deshacer.`,
        header: 'Confirmar eliminación',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Eliminar',
        rejectLabel: 'Cancelar',
        acceptClassName: 'p-button-danger',
        accept: async () => {
            try {
                await categoriasProductosService.eliminar(cat.id);
                setCategorias((prev) => prev.filter((c) => c.id !== cat.id));
                toast.current?.show({ severity: 'success', summary: 'Categoría eliminada', detail: cat.nombre, life: 3000 });
            } catch (error) {
                const detalle = detalleDelFallo(error, 'No se pudo eliminar la categoría.');
                if (detalle.includes('hay productos asociados') && cat.activo && puedeDesactivar) {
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
                    <h5 className="m-0">Categorías de productos</h5>
                    {!puedeEscribir && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
                </div>
                <div className="flex gap-2">
                    <span className="p-input-icon-left"><i className="pi pi-search" /><InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." /></span>
                    {puedeRegistrar && <Button label="Nueva" icon="pi pi-plus" onClick={abrirNuevo} />}
                </div>
            </div>
            {errorCarga && <Message severity="error" className="w-full mb-3" text={errorCarga} />}
            <DataTable value={categorias} loading={cargando || permisos.cargando} dataKey="id" filters={filtros} globalFilterFields={['nombre']} paginator rows={10} rowsPerPageOptions={[10, 25, 50]} emptyMessage={filtro ? 'No se encontraron categorías.' : 'No hay categorías registradas.'} responsiveLayout="scroll">
                <Column field="nombre" header="Nombre" sortable />
                <Column header="Estado" body={(cat: CategoriaProducto) => <Tag value={cat.activo ? 'Activo' : 'Inactivo'} severity={cat.activo ? 'success' : 'danger'} />} />
                <Column body={(cat: CategoriaProducto) => (
                    <div className="flex gap-2 justify-content-end">
                        <Button icon={puedeEscribir ? 'pi pi-pencil' : 'pi pi-eye'} rounded text tooltip={puedeEscribir ? 'Editar' : 'Ver'} onClick={() => abrirEdicion(cat)} />
                        {puedeDesactivar && <Button icon={cat.activo ? 'pi pi-ban' : 'pi pi-check-circle'} rounded text severity={cat.activo ? 'warning' : 'success'} tooltip={cat.activo ? 'Desactivar' : 'Activar'} onClick={() => confirmarEstado(cat)} />}
                        {puedeDesactivar && <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" onClick={() => eliminar(cat)} />}
                    </div>
                )} style={{ width: '12rem' }} />
            </DataTable>
            <Dialog visible={dialogo} onHide={() => setDialogo(false)} header={`${editando ? 'Editar' : 'Nueva'} categoría`} modal footer={
                <div className="flex justify-content-end gap-2">
                    <Button label="Cancelar" severity="secondary" outlined onClick={() => setDialogo(false)} />
                    <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />
                </div>
            } style={{ width: '32rem' }} breakpoints={{ '640px': '95vw' }} draggable={false}>
                <div className="field">
                    <label htmlFor="nombre-cat">Nombre *</label>
                    <InputText id="nombre-cat" value={nombre} maxLength={100} disabled={soloLectura} onChange={(e) => setNombre(e.target.value)} className={classNames('w-full', { 'p-invalid': errorNombre })} autoFocus />
                    {errorNombre && <small className="p-error">{errorNombre}</small>}
                </div>
                {!editando && <div className="flex align-items-center gap-2"><InputSwitch checked={activo} onChange={(e) => setActivo(e.value)} /><span>{activo ? 'Activo' : 'Inactivo'}</span></div>}
            </Dialog>
        </div>
    );
};

/* ============================================================
   PESTAÑA: UNIDADES DE MEDIDA
   ============================================================ */

const UnidadesPanel = () => {
    const [unidades, setUnidades] = useState<UnidadMedida[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorCarga, setErrorCarga] = useState<string | null>(null);
    const [dialogo, setDialogo] = useState(false);
    const [editando, setEditando] = useState<UnidadMedida | null>(null);
    const [nombre, setNombre] = useState('');
    const [abreviatura, setAbreviatura] = useState('');
    const [activo, setActivo] = useState(true);
    const [errores, setErrores] = useState<{ nombre?: string; abreviatura?: string }>({});
    const [guardando, setGuardando] = useState(false);
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('productos');
    const puedeEscribir = permisos.tiene('productos/registrar') || permisos.tiene('productos/modificar');
    const puedeRegistrar = permisos.tiene('productos/registrar');
    const puedeDesactivar = permisos.tiene('productos/desactivar');

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            setUnidades(await unidadesMedidaService.listar());
            setErrorCarga(null);
        } catch (error) {
            setUnidades([]);
            setErrorCarga(detalleDelFallo(error, 'No se pudieron cargar las unidades de medida.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { void cargar(); }, [cargar]);

    const abrirNuevo = () => {
        setEditando(null);
        setNombre('');
        setAbreviatura('');
        setActivo(true);
        setErrores({});
        setDialogo(true);
    };

    const abrirEdicion = (uni: UnidadMedida) => {
        setEditando(uni);
        setNombre(uni.nombre);
        setAbreviatura(uni.abreviatura);
        setActivo(uni.activo);
        setErrores({});
        setDialogo(true);
    };

    const validar = (): boolean => {
        const nuevosErrores = {
            nombre: !nombre.trim() ? 'Debe ingresar el nombre.' : undefined,
            abreviatura: !abreviatura.trim() ? 'Debe ingresar la abreviatura.' : undefined
        };
        setErrores(nuevosErrores);
        return !nuevosErrores.nombre && !nuevosErrores.abreviatura;
    };

    const guardar = async () => {
        if (!validar()) return;
        setGuardando(true);
        try {
            if (editando) {
                const cambios: CambiosDeUnidadMedida = { nombre: nombre.trim(), abreviatura: abreviatura.trim(), activo };
                const actualizado = await unidadesMedidaService.actualizar(editando.id, cambios);
                setUnidades((prev) => prev.map((u) => u.id === actualizado.id ? actualizado : u));
            } else {
                const datos: UnidadMedidaNueva = { nombre: nombre.trim(), abreviatura: abreviatura.trim(), activo };
                const creado = await unidadesMedidaService.crear(datos);
                setUnidades((prev) => [...prev, creado]);
            }
            setDialogo(false);
            toast.current?.show({ severity: 'success', summary: editando ? 'Unidad actualizada' : 'Unidad creada', detail: nombre.trim(), life: 3000 });
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo guardar el registro, intente nuevamente.'), life: 4000 });
        } finally {
            setGuardando(false);
        }
    };

    const cambiarEstado = async (uni: UnidadMedida) => {
        try {
            const actualizado = await unidadesMedidaService.cambiarEstado(uni.id, !uni.activo);
            setUnidades((prev) => prev.map((u) => u.id === actualizado.id ? actualizado : u));
        } catch (error) {
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, 'No se pudo cambiar el estado.'), life: 4000 });
        }
    };

    const confirmarEstado = (uni: UnidadMedida) => confirmDialog({
        message: `¿${uni.activo ? 'Desactivar' : 'Activar'} la unidad "${uni.nombre}"?`,
        header: 'Cambiar estado',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: uni.activo ? 'Desactivar' : 'Activar',
        rejectLabel: 'Cancelar',
        acceptClassName: uni.activo ? 'p-button-danger' : undefined,
        accept: () => cambiarEstado(uni)
    });

    const eliminar = (uni: UnidadMedida) => confirmDialog({
        message: `¿Eliminar "${uni.nombre}"? Esta acción no se puede deshacer.`,
        header: 'Confirmar eliminación',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Eliminar',
        rejectLabel: 'Cancelar',
        acceptClassName: 'p-button-danger',
        accept: async () => {
            try {
                await unidadesMedidaService.eliminar(uni.id);
                setUnidades((prev) => prev.filter((u) => u.id !== uni.id));
                toast.current?.show({ severity: 'success', summary: 'Unidad eliminada', detail: uni.nombre, life: 3000 });
            } catch (error) {
                const detalle = detalleDelFallo(error, 'No se pudo eliminar la unidad.');
                if (detalle.includes('hay productos asociados') && uni.activo && puedeDesactivar) {
                    confirmDialog({
                        message: `${detalle} ¿Desea desactivarla?`,
                        header: 'No se puede eliminar',
                        acceptLabel: 'Desactivar',
                        rejectLabel: 'Cerrar',
                        acceptClassName: 'p-button-danger',
                        accept: () => cambiarEstado(uni)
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
                    <h5 className="m-0">Unidades de medida</h5>
                    {!puedeEscribir && !permisos.cargando && <Tag value="Solo lectura" severity="info" icon="pi pi-eye" />}
                </div>
                <div className="flex gap-2">
                    <span className="p-input-icon-left"><i className="pi pi-search" /><InputText value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Buscar..." /></span>
                    {puedeRegistrar && <Button label="Nueva" icon="pi pi-plus" onClick={abrirNuevo} />}
                </div>
            </div>
            {errorCarga && <Message severity="error" className="w-full mb-3" text={errorCarga} />}
            <DataTable value={unidades} loading={cargando || permisos.cargando} dataKey="id" filters={filtros} globalFilterFields={['nombre', 'abreviatura']} paginator rows={10} rowsPerPageOptions={[10, 25, 50]} emptyMessage={filtro ? 'No se encontraron unidades.' : 'No hay unidades registradas.'} responsiveLayout="scroll">
                <Column field="nombre" header="Nombre" sortable />
                <Column field="abreviatura" header="Abreviatura" sortable />
                <Column header="Estado" body={(uni: UnidadMedida) => <Tag value={uni.activo ? 'Activo' : 'Inactivo'} severity={uni.activo ? 'success' : 'danger'} />} />
                <Column body={(uni: UnidadMedida) => (
                    <div className="flex gap-2 justify-content-end">
                        <Button icon={puedeEscribir ? 'pi pi-pencil' : 'pi pi-eye'} rounded text tooltip={puedeEscribir ? 'Editar' : 'Ver'} onClick={() => abrirEdicion(uni)} />
                        {puedeDesactivar && <Button icon={uni.activo ? 'pi pi-ban' : 'pi pi-check-circle'} rounded text severity={uni.activo ? 'warning' : 'success'} tooltip={uni.activo ? 'Desactivar' : 'Activar'} onClick={() => confirmarEstado(uni)} />}
                        {puedeDesactivar && <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" onClick={() => eliminar(uni)} />}
                    </div>
                )} style={{ width: '12rem' }} />
            </DataTable>
            <Dialog visible={dialogo} onHide={() => setDialogo(false)} header={`${editando ? 'Editar' : 'Nueva'} unidad de medida`} modal footer={
                <div className="flex justify-content-end gap-2">
                    <Button label="Cancelar" severity="secondary" outlined onClick={() => setDialogo(false)} />
                    <Button label={editando ? 'Actualizar' : 'Guardar'} icon="pi pi-check" onClick={guardar} loading={guardando} />
                </div>
            } style={{ width: '32rem' }} breakpoints={{ '640px': '95vw' }} draggable={false}>
                <div className="field">
                    <label htmlFor="nombre-uni">Nombre *</label>
                    <InputText id="nombre-uni" value={nombre} maxLength={100} disabled={soloLectura} onChange={(e) => setNombre(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.nombre })} autoFocus />
                    {errores.nombre && <small className="p-error">{errores.nombre}</small>}
                </div>
                <div className="field">
                    <label htmlFor="abreviatura">Abreviatura *</label>
                    <InputText id="abreviatura" value={abreviatura} maxLength={5} disabled={soloLectura} onChange={(e) => setAbreviatura(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.abreviatura })} />
                    {errores.abreviatura && <small className="p-error">{errores.abreviatura}</small>}
                </div>
                {!editando && <div className="flex align-items-center gap-2"><InputSwitch checked={activo} onChange={(e) => setActivo(e.value)} /><span>{activo ? 'Activo' : 'Inactivo'}</span></div>}
            </Dialog>
        </div>
    );
};

/* ============================================================
   PÁGINA PRINCIPAL CON PESTAÑAS
   ============================================================ */

export default function ProductosRepuestosPage() {
    const [pestanaActiva, setPestanaActiva] = useState(0);

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <ConfirmDialog />
                    <TabView activeIndex={pestanaActiva} onTabChange={(e) => setPestanaActiva(e.index)}>
                        <TabPanel header="Categorías" leftIcon="pi pi-tags mr-2">
                            <CategoriasPanel />
                        </TabPanel>
                        <TabPanel header="Unidades de medida" leftIcon="pi pi-ruler mr-2">
                            <UnidadesPanel />
                        </TabPanel>
                    </TabView>
                </div>
            </div>
        </div>
    );
}