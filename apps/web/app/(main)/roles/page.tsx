'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { SelectButton } from 'primereact/selectbutton';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Rol, RolNuevo } from '@/types';
import { MODULOS, NIVELES, NivelAcceso, NivelesPorModulo, nivelDeAcceso, nivelesACsv, nivelesDesdeCsv } from '../../../data/pantallas';
import { ErrorDeNegocio, rolesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSesion } from '../../../layout/context/sesioncontext';

type Errores = Partial<Record<'nombre' | 'descripcion' | 'permisos', string>>;

const SIN_PERMISOS: NivelesPorModulo = MODULOS.reduce<NivelesPorModulo>((acumulado, modulo) => {
    acumulado[modulo.modulo] = 'ninguno';
    return acumulado;
}, {});

const RolesPage = () => {
    const [roles, setRoles] = useState<Rol[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<Rol | null>(null);
    const [nombre, setNombre] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [activo, setActivo] = useState(true);
    const [niveles, setNiveles] = useState<NivelesPorModulo>(SIN_PERMISOS);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('roles');
    const soloLectura = !permisos.puedeEditar;
    const { rol: rolPropio, refrescar } = useSesion();

    /** El rol con el que estoy logueado: no me puedo dejar sin acceso a esta pantalla. */
    const esMiRol = (rol: Rol) => rol.id === rolPropio?.id;

    const cargar = async () => {
        setCargando(true);

        try {
            setRoles(await rolesService.listar());
        } catch (error) {
            mostrarError(error);
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mostrarError = (error: unknown) => {
        const detalle = error instanceof ErrorDeNegocio ? error.message : 'Ocurrió un error inesperado.';
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 4000 });
    };

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setEditando(null);
        setNombre('');
        setDescripcion('');
        setActivo(true);
        setNiveles(SIN_PERMISOS);
        setErrores({});
        setDialogoVisible(true);
    };

    const abrirEdicion = (rol: Rol) => {
        setEditando(rol);
        setNombre(rol.nombre);
        setDescripcion(rol.descripcion);
        setActivo(rol.activo);
        setNiveles(nivelesDesdeCsv(rol.pantallas));
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
    };

    const cambiarNivel = (modulo: string, nivel: NivelAcceso | null) => {
        // SelectButton devuelve null al hacer clic sobre la opción ya activa.
        if (nivel === null) {
            return;
        }

        setNiveles((previos) => ({ ...previos, [modulo]: nivel }));
        setErrores((previos) => ({ ...previos, permisos: undefined }));
    };

    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!nombre.trim()) {
            nuevos.nombre = 'El nombre es obligatorio.';
        }

        if (!descripcion.trim()) {
            nuevos.descripcion = 'La descripción es obligatoria.';
        }

        // Un rol sin ninguna pantalla no puede ni entrar al sistema.
        if (!nivelesACsv(niveles)) {
            nuevos.permisos = 'Asigná acceso a al menos un módulo.';
        } else if (editando && esMiRol(editando) && niveles.roles !== 'edicion') {
            // Si me quito la edición sobre roles, ya no puedo volver a dárela a nadie.
            nuevos.permisos = 'No podés quitarle la edición de roles a tu propio rol: quedarías sin forma de administrar los permisos.';
        }

        setErrores(nuevos);

        return Object.keys(nuevos).length === 0;
    };

    const guardar = async () => {
        if (!validar()) {
            return;
        }

        setGuardando(true);

        try {
            const datos: RolNuevo = {
                nombre: nombre.trim(),
                descripcion: descripcion.trim(),
                pantallas: nivelesACsv(niveles),
                activo
            };

            if (editando) {
                const actualizado = await rolesService.actualizar(editando.id, datos);
                setRoles((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

                // Si edité mi propio rol, los permisos vigentes cambiaron: hay que releerlos.
                if (esMiRol(actualizado)) {
                    await refrescar();
                }
            } else {
                const creado = await rolesService.crear(datos);
                setRoles((previos) => [...previos, creado]);
            }

            toast.current?.show({
                severity: 'success',
                summary: editando ? 'Rol actualizado' : 'Rol creado',
                detail: datos.nombre,
                life: 3000
            });

            cerrarDialogo();
        } catch (error) {
            mostrarError(error);
        } finally {
            setGuardando(false);
        }
    };

    const confirmarEliminar = (rol: Rol) => {
        confirmDialog({
            message: `¿Eliminar el rol "${rol.nombre}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await rolesService.eliminar(rol.id);
                    setRoles((previos) => previos.filter((item) => item.id !== rol.id));
                    toast.current?.show({ severity: 'success', summary: 'Rol eliminado', detail: rol.nombre, life: 3000 });
                } catch (error) {
                    // El servicio rechaza el borrado si hay usuarios con el rol.
                    mostrarError(error);
                }
            }
        });
    };

    /* --- render --- */

    /** Resumen legible de los permisos, para no mostrar el CSV crudo en la grilla. */
    const columnaAccesos = (rol: Rol) => {
        const conAcceso = MODULOS.filter((modulo) => nivelDeAcceso(rol.pantallas, modulo.modulo) !== 'ninguno');

        if (conAcceso.length === 0) {
            return <span className="text-500">Sin acceso</span>;
        }

        return (
            <div className="flex flex-wrap gap-1">
                {conAcceso.map((modulo) => {
                    const nivel = nivelDeAcceso(rol.pantallas, modulo.modulo);

                    return <Tag key={modulo.modulo} value={modulo.etiqueta} severity={nivel === 'edicion' ? 'success' : 'info'} icon={nivel === 'edicion' ? 'pi pi-pencil' : 'pi pi-eye'} />;
                })}
            </div>
        );
    };

    const columnaEstado = (rol: Rol) => <Tag value={rol.activo ? 'Activo' : 'Inactivo'} severity={rol.activo ? 'success' : 'danger'} />;

    const columnaAcciones = (rol: Rol) => (
        <div className="flex gap-2 justify-content-end">
            <Button icon={soloLectura ? 'pi pi-eye' : 'pi pi-pencil'} rounded text tooltip={soloLectura ? 'Ver' : 'Editar'} tooltipOptions={{ position: 'top' }} onClick={() => abrirEdicion(rol)} />
            {!soloLectura && !esMiRol(rol) && <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(rol)} />}
        </div>
    );

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Roles y permisos</h5>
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
            <Button label={soloLectura ? 'Cerrar' : 'Cancelar'} severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            {!soloLectura && <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />}
        </div>
    );

    const tituloDelDialogo = soloLectura ? 'Detalle del rol' : editando ? 'Editar rol' : 'Nuevo rol';
    const obligatorio = soloLectura ? '' : ' *';

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    <DataTable
                        value={roles}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        globalFilter={filtro}
                        globalFilterFields={['nombre', 'descripcion']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage="No hay roles cargados."
                        responsiveLayout="scroll"
                    >
                        <Column field="nombre" header="Rol" sortable style={{ width: '14rem' }} />
                        <Column field="descripcion" header="Descripción" sortable />
                        <Column header="Accesos" body={columnaAccesos} />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '8rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header={tituloDelDialogo} footer={pieDelDialogo} modal style={{ width: '42rem' }} breakpoints={{ '640px': '95vw' }} draggable={false}>
                        <div className="formgrid grid pt-2">
                            <div className="field col-12 md:col-5">
                                <label htmlFor="nombre">Nombre{obligatorio}</label>
                                <InputText id="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} className={classNames('w-full', { 'p-invalid': errores.nombre })} disabled={soloLectura} autoFocus />
                                {errores.nombre && <small className="p-error block mt-1">{errores.nombre}</small>}
                            </div>

                            <div className="field col-12 md:col-7">
                                <label htmlFor="descripcion">Descripción{obligatorio}</label>
                                <InputText
                                    id="descripcion"
                                    value={descripcion}
                                    onChange={(e) => setDescripcion(e.target.value)}
                                    className={classNames('w-full', { 'p-invalid': errores.descripcion })}
                                    disabled={soloLectura}
                                />
                                {errores.descripcion && <small className="p-error block mt-1">{errores.descripcion}</small>}
                            </div>

                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <InputSwitch checked={activo} onChange={(e) => setActivo(e.value as boolean)} disabled={soloLectura || Boolean(editando && esMiRol(editando))} />
                                    <span>{activo ? 'Activo' : 'Inactivo'}</span>
                                    {editando && esMiRol(editando) && <small className="text-500">No podés desactivar tu propio rol.</small>}
                                </div>
                            </div>

                            <div className="field col-12">
                                <label className="block">Permisos por módulo{obligatorio}</label>

                                <div className="flex flex-column gap-2">
                                    {MODULOS.map((modulo) => (
                                        <div key={modulo.modulo} className="flex flex-column md:flex-row md:align-items-center md:justify-content-between gap-2 p-2 border-round surface-hover">
                                            <div>
                                                <span className="font-medium">{modulo.etiqueta}</span>
                                                {!modulo.permiteEdicion && <div className="text-500 text-sm">Módulo de consulta</div>}
                                            </div>
                                            <SelectButton
                                                value={niveles[modulo.modulo] ?? 'ninguno'}
                                                onChange={(e) => cambiarNivel(modulo.modulo, e.value)}
                                                options={modulo.permiteEdicion ? NIVELES : NIVELES.filter((nivel) => nivel.valor !== 'edicion')}
                                                optionLabel="etiqueta"
                                                optionValue="valor"
                                                disabled={soloLectura}
                                                allowEmpty={false}
                                            />
                                        </div>
                                    ))}
                                </div>

                                {errores.permisos && <small className="p-error block mt-2">{errores.permisos}</small>}
                            </div>
                        </div>
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default RolesPage;
