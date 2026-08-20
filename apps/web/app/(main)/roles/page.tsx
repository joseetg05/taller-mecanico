'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Accordion, AccordionTab } from 'primereact/accordion';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Permiso, Rol, RolNuevo } from '@/types';
import { CLAVES_DE_ADMINISTRACION, accionDeClave, claveConsultar, claveModificar, etiquetaDeModulo, moduloDeClave, ordenarClaves } from '../../../data/permisos';
import { MENSAJE_ALTA_EXITOSA, MENSAJE_DESCRIPCION_REQUERIDA, MENSAJE_NOMBRE_REQUERIDO, MENSAJE_SIN_PERMISOS } from '../../../data/roles';
import { ErrorDeNegocio, permisosService, rolesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSesion } from '../../../layout/context/sesioncontext';

type Errores = Partial<Record<'nombre' | 'descripcion' | 'permisos', string>>;

/** El catálogo son 43 permisos: se piden todos de una, no paginados. */
const TAMANIO_DEL_CATALOGO = 200;

/**
 * Mensaje del criterio 5 de la #23. Sin estas claves nadie puede volver a repartir
 * accesos, así que la casilla no se puede desmarcar cuando quitarla dejaría al usuario
 * logueado sin el permiso por ningún otro de sus roles (#24).
 */
const NO_AUTO_BLOQUEO: Record<string, string> = {
    [claveModificar('roles')]: 'No puede quitarle a su propio rol el permiso de administrar roles: quedaría sin forma de administrar los accesos.',
    [claveModificar('permisos')]: 'No puede quitarle a su propio rol el permiso de administrar permisos: quedaría sin forma de administrar el catálogo.'
};

/** El catálogo agrupado por módulo, en el orden en que se muestra el acordeón. */
interface GrupoDeModulo {
    modulo: string;
    etiqueta: string;
    permisos: Permiso[];
}

function agruparPorModulo(permisos: Permiso[]): GrupoDeModulo[] {
    const porModulo = new Map<string, Permiso[]>();

    permisos.forEach((permiso) => {
        const modulo = permiso.modulo || moduloDeClave(permiso.nombre);
        porModulo.set(modulo, [...(porModulo.get(modulo) ?? []), permiso]);
    });

    return Array.from(porModulo.entries())
        .map(([modulo, delModulo]) => ({
            modulo,
            etiqueta: etiquetaDeModulo(modulo),
            permisos: [...delModulo].sort((a, b) => accionDeClave(a.nombre).localeCompare(accionDeClave(b.nombre)))
        }))
        .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta));
}

const RolesPage = () => {
    const [roles, setRoles] = useState<Rol[]>([]);
    const [catalogo, setCatalogo] = useState<Permiso[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<Rol | null>(null);
    const [nombre, setNombre] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [activo, setActivo] = useState(true);
    const [seleccionados, setSeleccionados] = useState<string[]>([]);
    const [errores, setErrores] = useState<Errores>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('roles');
    const soloLectura = !permisos.puedeEditar;
    const { roles: misRoles, permisos: misPermisos, refrescar } = useSesion();

    /** Uno de los roles con los que estoy logueado. Con varios, alcanza que esté entre ellos. */
    const esMiRol = (rol: Rol) => misRoles.some((mio) => mio.id === rol.id);

    /**
     * ¿Quitarle esta clave al rol que estoy editando me deja sin ella?
     *
     * Con varios roles la pregunta ya no es "¿es mi rol?" sino "¿me queda el permiso
     * por algún otro?" (#24). Si otro de mis roles activos también la otorga, sacarla
     * de este no me bloquea; si es el único que la aporta, sí.
     */
    const perderiaLaClave = (clave: string): boolean => {
        if (!editando || !esMiRol(editando)) {
            return false;
        }

        const laAportaOtro = misRoles.some((mio) => mio.id !== editando.id && mio.activo && mio.permisos.includes(clave));

        return misPermisos.includes(clave) && !laAportaOtro;
    };

    const grupos = useMemo(() => agruparPorModulo(catalogo), [catalogo]);
    const marcados = useMemo(() => new Set(seleccionados), [seleccionados]);

    /**
     * La grilla se arma con los roles; el catálogo de permisos es del diálogo (también
     * en modo lectura, que muestra las casillas marcadas).
     *
     * Los dos se piden a la vez pero el catálogo tolera su propio fallo: quien tiene
     * `roles/consultar` y no `permisos/consultar` recibe un 403 sólo por el catálogo, y
     * antes ese 403 tumbaba la carga entera y dejaba la grilla vacía — la pantalla que
     * sí podía ver no le mostraba nada.
     */
    const cargar = async () => {
        setCargando(true);

        try {
            // Sólo los permisos activos: un permiso desactivado ya no se otorga.
            const [listaDeRoles, pagina] = await Promise.all([rolesService.listar(), permisosService.listar({ pagina: 1, tamanioPagina: TAMANIO_DEL_CATALOGO }).catch(() => null)]);

            setRoles(listaDeRoles);
            setCatalogo((pagina?.items ?? []).filter((permiso) => permiso.activo));

            if (!pagina) {
                toast.current?.show({
                    severity: 'warn',
                    summary: 'Catálogo de permisos no disponible',
                    detail: 'No se pudo cargar el catálogo. Falta permiso de consulta sobre el módulo de permisos.',
                    life: 6000
                });
            }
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
        setSeleccionados([]);
        setErrores({});
        setDialogoVisible(true);
    };

    const abrirEdicion = (rol: Rol) => {
        setEditando(rol);
        setNombre(rol.nombre);
        setDescripcion(rol.descripcion);
        setActivo(rol.activo);
        setSeleccionados(ordenarClaves(rol.permisos));
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
    };

    const existeEnCatalogo = (clave: string) => catalogo.some((permiso) => permiso.nombre === clave);

    /**
     * Desactivar un rol lo deja sin aportar permisos. Sólo se bloquea si es el único de
     * mis roles que otorga la administración: con dos roles administradores, desactivar
     * uno no me deja afuera (#24).
     */
    const esMiUnicoRolAdministrador = Boolean(editando) && CLAVES_DE_ADMINISTRACION.some((clave) => perderiaLaClave(clave));

    /**
     * Criterio 5: si estoy editando mi propio rol, las claves de administración no se
     * pueden desmarcar. Se avisa y la selección queda como estaba.
     */
    const bloqueaElDesmarcado = (clave: string): boolean => {
        if (!CLAVES_DE_ADMINISTRACION.includes(clave) || !perderiaLaClave(clave)) {
            return false;
        }

        const mensaje = NO_AUTO_BLOQUEO[clave];

        setErrores((previos) => ({ ...previos, permisos: mensaje }));
        toast.current?.show({ severity: 'warn', summary: 'Permiso obligatorio', detail: mensaje, life: 6000 });

        return true;
    };

    const aplicarSeleccion = (claves: string[]) => {
        setSeleccionados(ordenarClaves(claves));
        setErrores((previos) => ({ ...previos, permisos: undefined }));
    };

    const alternarPermiso = (clave: string, marcar: boolean) => {
        if (marcar) {
            // Sin `modulo/consultar` no se puede abrir la pantalla del módulo, así que
            // marcar cualquier acción arrastra la de consulta si el catálogo la tiene.
            const consultar = claveConsultar(moduloDeClave(clave));
            const arrastradas = consultar !== clave && existeEnCatalogo(consultar) ? [consultar] : [];

            aplicarSeleccion([...seleccionados, clave, ...arrastradas]);
            return;
        }

        if (bloqueaElDesmarcado(clave)) {
            return;
        }

        aplicarSeleccion(seleccionados.filter((item) => item !== clave));
    };

    const alternarModulo = (grupo: GrupoDeModulo, marcar: boolean) => {
        const delModulo = grupo.permisos.map((permiso) => permiso.nombre);

        if (marcar) {
            aplicarSeleccion([...seleccionados, ...delModulo]);
            return;
        }

        // Desmarcar el módulo entero no puede saltearse el criterio 5.
        const protegidas = delModulo.filter((clave) => CLAVES_DE_ADMINISTRACION.includes(clave) && marcados.has(clave));

        if (protegidas.some((clave) => bloqueaElDesmarcado(clave))) {
            return;
        }

        aplicarSeleccion(seleccionados.filter((clave) => !delModulo.includes(clave)));
    };

    const validar = (): boolean => {
        const nuevos: Errores = {};

        if (!nombre.trim()) {
            // Criterio 2 de la #35: el literal nombra el campo, así que va en el error del
            // campo y no hace falta un resumen arriba del diálogo como el de la #32.
            nuevos.nombre = MENSAJE_NOMBRE_REQUERIDO;
        }

        if (!descripcion.trim()) {
            nuevos.descripcion = MENSAJE_DESCRIPCION_REQUERIDA;
        }

        if (seleccionados.length === 0) {
            // Criterio 4: un rol sin permisos no puede ni entrar al sistema.
            nuevos.permisos = MENSAJE_SIN_PERMISOS;
        } else if (editando && esMiRol(editando)) {
            const faltante = CLAVES_DE_ADMINISTRACION.filter((clave) => existeEnCatalogo(clave) && perderiaLaClave(clave)).find((clave) => !marcados.has(clave));

            if (faltante) {
                nuevos.permisos = NO_AUTO_BLOQUEO[faltante];
            }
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
                permisos: ordenarClaves(seleccionados),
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

            /*
             * Criterio 4 de la #35: el literal es del **alta**. La edición conserva su
             * 'Rol actualizado' —el mismo criterio que se usó en usuarios— porque la #36
             * no pide cambiarlo y «guardado» diría menos que «actualizado».
             */
            toast.current?.show({
                severity: 'success',
                summary: editando ? 'Rol actualizado' : MENSAJE_ALTA_EXITOSA,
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

    /** Resumen por módulo: 43 claves crudas no se leen en una grilla. */
    const columnaAccesos = (rol: Rol) => {
        if (rol.permisos.length === 0) {
            return <span className="text-500">Sin permisos</span>;
        }

        const porModulo = new Map<string, number>();
        rol.permisos.forEach((clave) => {
            const modulo = moduloDeClave(clave);
            porModulo.set(modulo, (porModulo.get(modulo) ?? 0) + 1);
        });

        return (
            <div className="flex flex-wrap gap-1">
                {Array.from(porModulo.entries())
                    .sort((a, b) => etiquetaDeModulo(a[0]).localeCompare(etiquetaDeModulo(b[0])))
                    .map(([modulo, cantidad]) => (
                        <Tag key={modulo} value={`${etiquetaDeModulo(modulo)} (${cantidad})`} severity="info" />
                    ))}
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

    /** Encabezado del acordeón: nombre del módulo, contador y «marcar todo». */
    const encabezadoDelModulo = (grupo: GrupoDeModulo) => {
        const delModulo = grupo.permisos.map((permiso) => permiso.nombre);
        const cantidad = delModulo.filter((clave) => marcados.has(clave)).length;
        const todos = cantidad === delModulo.length;

        return (
            <div className="flex align-items-center justify-content-between w-full gap-3">
                <span className="flex align-items-center gap-2">
                    <span className="font-medium">{grupo.etiqueta}</span>
                    <Tag value={`${cantidad}/${delModulo.length}`} severity={cantidad === 0 ? undefined : todos ? 'success' : 'info'} />
                </span>
                {!soloLectura && (
                    <Button
                        label={todos ? 'Quitar todo' : 'Marcar todo'}
                        text
                        size="small"
                        className="p-0"
                        onClick={(evento) => {
                            // El botón vive en el header del tab: sin esto se abre o cierra.
                            evento.stopPropagation();
                            alternarModulo(grupo, !todos);
                        }}
                    />
                )}
            </div>
        );
    };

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

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header={tituloDelDialogo} footer={pieDelDialogo} modal style={{ width: '52rem' }} breakpoints={{ '960px': '95vw' }} draggable={false}>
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
                                    <InputSwitch checked={activo} onChange={(e) => setActivo(e.value as boolean)} disabled={soloLectura || esMiUnicoRolAdministrador} />
                                    <span>{activo ? 'Activo' : 'Inactivo'}</span>
                                    {esMiUnicoRolAdministrador && <small className="text-500">No puede desactivar el único de sus roles que administra los accesos.</small>}
                                </div>
                            </div>

                            <div className="field col-12">
                                <div className="flex align-items-center justify-content-between mb-2">
                                    <label className="m-0">Permisos{obligatorio}</label>
                                    <small className="text-500">
                                        {seleccionados.length} de {catalogo.length} permisos
                                    </small>
                                </div>

                                {catalogo.length === 0 && !cargando && <small className="text-500 block">No hay permisos activos en el catálogo.</small>}

                                {/* Sin `activeIndex`: el acordeón se maneja solo y arranca con todo cerrado. */}
                                <Accordion multiple>
                                    {grupos.map((grupo) => (
                                        <AccordionTab key={grupo.modulo} header={encabezadoDelModulo(grupo)}>
                                            <div className="grid">
                                                {grupo.permisos.map((permiso) => (
                                                    <div key={permiso.nombre} className="col-12 md:col-6">
                                                        <div className="flex align-items-start gap-2">
                                                            <Checkbox
                                                                inputId={permiso.nombre}
                                                                checked={marcados.has(permiso.nombre)}
                                                                disabled={soloLectura}
                                                                onChange={(e) => alternarPermiso(permiso.nombre, Boolean(e.checked))}
                                                            />
                                                            <label htmlFor={permiso.nombre} className="cursor-pointer">
                                                                <span className="block">{permiso.descripcion || permiso.nombre}</span>
                                                                <small className="text-500">{permiso.nombre}</small>
                                                            </label>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </AccordionTab>
                                    ))}
                                </Accordion>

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
