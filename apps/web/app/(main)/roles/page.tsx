'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Accordion, AccordionTab } from 'primereact/accordion';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column, ColumnSortEvent } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { FilterMatchMode } from 'primereact/api';
import { Message } from 'primereact/message';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Permiso, Rol, RolNuevo } from '@/types';
import { CLAVES_DE_ADMINISTRACION, accionDeClave, claveConsultar, claveModificar, etiquetaDeModulo, moduloDeClave, ordenarClaves } from '../../../data/permisos';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    CONFIRMAR_DESACTIVACION,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_BORRADO_FALLIDO,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_DESCRIPCION_REQUERIDA,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_NOMBRE_REQUERIDO,
    MENSAJE_SIN_PERMISOS
} from '../../../data/roles';
import { ErrorDeNegocio, ErrorHttp, permisosService, rolesService } from '../../../services';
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

const FALLO_INESPERADO = MENSAJE_ERROR_INESPERADO;

/**
 * El texto que se le muestra al usuario cuando una operación falla, con el mismo
 * criterio que la pantalla de usuarios (#32 a #34): los mensajes que la API **redactó
 * para el usuario** —un 4xx de negocio, como el rechazo del criterio 4 o el del criterio
 * 5— se muestran tal cual; cualquier otra cosa —un 5xx, una caída de red— es el literal
 * de la operación, porque `'Internal server error'` en un toast no le dice nada a nadie.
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

const RolesPage = () => {
    const [roles, setRoles] = useState<Rol[]>([]);
    const [catalogo, setCatalogo] = useState<Permiso[]>([]);
    const [cargando, setCargando] = useState(true);
    /**
     * Por qué falló la lectura de la lista (criterio 5 de la #37), o `null` si no falló.
     *
     * Es estado y no un toast a propósito: mientras esté puesto, la grilla muestra el
     * mensaje con un botón que reintenta. Un toast se va solo y deja la pantalla diciendo
     * 'No hay roles cargados.', que es mentira.
     */
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);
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
        setErrorDeCarga(null);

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
            /*
             * Criterio 5 de la #37: el literal —o el mensaje que la API redactó para el
             * usuario, si es un 4xx— en la grilla, con reintento. La lista se deja vacía en
             * vez de conservar una copia vieja: mostrar datos de hace un rato como si
             * fueran los actuales es peor que decir que no se pudo leer.
             */
            setRoles([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mostrarError = (error: unknown, respaldo = FALLO_INESPERADO) => {
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, respaldo), life: 4000 });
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
                /*
                 * Sin `activo`: desde la #36 el estado va por su propio endpoint y el PATCH
                 * general responde 400 si le llega. El diálogo de edición muestra el estado
                 * pero no lo cambia — para eso está el botón de la fila.
                 */
                const { activo: _sinEstado, ...cambios } = datos;
                const actualizado = await rolesService.actualizar(editando.id, cambios);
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

    /* --- estado (criterios 2 y 5 de la #36) --- */

    const cambiarEstado = async (rol: Rol) => {
        try {
            const actualizado = await rolesService.cambiarEstado(rol.id, !rol.activo);
            setRoles((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

            // Desactivar un rol propio lo rechaza la API, así que acá el rol siempre es
            // ajeno; pero si además era mío por otro camino, los permisos vigentes
            // cambiaron y hay que releerlos, igual que al editarlo.
            if (esMiRol(actualizado)) {
                await refrescar();
            }

            toast.current?.show({
                severity: 'success',
                summary: actualizado.activo ? 'Rol activado' : 'Rol desactivado',
                detail: actualizado.nombre,
                life: 3000
            });
        } catch (error) {
            // El rechazo del criterio 5 llega como 400 con su literal, así que se muestra
            // tal cual (`mostrarError` ya distingue el error de negocio del inesperado).
            mostrarError(error, MENSAJE_ESTADO_FALLIDO);
        }
    };

    /**
     * Criterio 2 de la #36: **sólo** la desactivación pide confirmación, con el literal
     * completo. Activar no necesita advertencia, y todo el trabajo va dentro de `accept`
     * para que cancelar no cambie nada.
     */
    const confirmarCambioDeEstado = (rol: Rol) => {
        if (rol.activo) {
            confirmDialog({
                message: CONFIRMAR_DESACTIVACION,
                header: 'Desactivar rol',
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: 'Desactivar',
                rejectLabel: 'Cancelar',
                acceptClassName: 'p-button-danger',
                accept: () => cambiarEstado(rol)
            });
            return;
        }

        cambiarEstado(rol);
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
                    /*
                     * Criterio 4 de la #36: el rechazo llega con la cantidad de usuarios
                     * —la cuenta la hace `sp_Roles_Eliminar`, que ya la calcula para
                     * decidir— y acá se ofrece la alternativa en el mismo lugar donde se
                     * dio la noticia, en vez de un toast que sólo dice que no se pudo.
                     *
                     * Sólo si el rol está activo: ofrecer desactivar uno que ya está
                     * inactivo no lleva a ninguna parte.
                     */
                    const detalle = detalleDelFallo(error, MENSAJE_BORRADO_FALLIDO);

                    if (rol.activo) {
                        confirmDialog({
                            message: `${detalle} ¿Desea desactivarlo? Los usuarios que lo tengan perderán esos permisos.`,
                            header: 'No se puede eliminar',
                            icon: 'pi pi-info-circle',
                            acceptLabel: 'Desactivar',
                            rejectLabel: 'Cerrar',
                            accept: () => cambiarEstado(rol)
                        });
                        return;
                    }

                    mostrarError(error, MENSAJE_BORRADO_FALLIDO);
                }
            }
        });
    };

    /* --- render --- */

    /**
     * Cantidad de permisos otorgados (criterio 1). El número solo, sobre el total del
     * catálogo cuando se lo pudo leer: '11' dice poco, '11 de 43' dice cuánto es.
     */
    const columnaCantidadDePermisos = (rol: Rol) => (
        <span>
            {rol.permisos.length}
            {catalogo.length > 0 && <span className="text-500"> de {catalogo.length}</span>}
        </span>
    );

    /**
     * El orden de la columna de permisos, por el largo del arreglo.
     *
     * `DataTable` identifica la columna que se ordena buscando la que tenga ese `field`,
     * así que la `Column` necesita `field="permisos"` además de esta función.
     */
    const ordenarPorCantidadDePermisos = (evento: ColumnSortEvent) =>
        [...(evento.data as Rol[])].sort((a, b) => (a.permisos.length - b.permisos.length) * (evento.order ?? 1));

    /**
     * Usuarios con el rol asignado (criterio 1). El dato viene de la API en la propia
     * fila —lo cuenta `sp_Roles_Listar` sobre `RolesXUsuarios`—, así que la columna
     * ordena por `field` sin función propia.
     *
     * El cero se atenúa: 'Sin usuarios' se lee más rápido que un 0 entre números.
     */
    const columnaUsuarios = (rol: Rol) => (rol.usuariosAsignados === 0 ? <span className="text-500">Sin usuarios</span> : <span>{rol.usuariosAsignados}</span>);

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

    /**
     * Editar, activar/desactivar y eliminar.
     *
     * El botón de estado no aparece sobre un rol propio que está activo: desactivarlo es
     * justo lo que prohíbe el criterio 5, y ofrecer el botón para que la API responda 400
     * es peor experiencia que no ofrecerlo. Si el rol propio estuviera inactivo —posible
     * con varios roles (#24)— el botón sí aparece, porque activarlo no deja a nadie
     * afuera.
     *
     * La regla de verdad la impone la API: esconder el botón es cortesía, no seguridad.
     */
    const columnaAcciones = (rol: Rol) => {
        const puedeCambiarEstado = !esMiRol(rol) || !rol.activo;

        return (
            <div className="flex gap-2 justify-content-end">
                <Button icon={soloLectura ? 'pi pi-eye' : 'pi pi-pencil'} rounded text tooltip={soloLectura ? 'Ver' : 'Editar'} tooltipOptions={{ position: 'top' }} onClick={() => abrirEdicion(rol)} />
                {!soloLectura && puedeCambiarEstado && (
                    <Button
                        icon={rol.activo ? 'pi pi-ban' : 'pi pi-check-circle'}
                        rounded
                        text
                        severity={rol.activo ? 'warning' : 'success'}
                        tooltip={rol.activo ? 'Desactivar' : 'Activar'}
                        tooltipOptions={{ position: 'top' }}
                        onClick={() => confirmarCambioDeEstado(rol)}
                    />
                )}
                {!soloLectura && !esMiRol(rol) && <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(rol)} />}
            </div>
        );
    };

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

    /**
     * El buscador (criterio 3 de la #37), como entrada `global` de `filters` y no con la
     * prop `globalFilter`.
     *
     * No es cosmético: con `globalFilter` a secas y sin `filters`, `DataTable` llama a
     * `getActiveFilters(undefined)` y la pantalla se cae con 'Cannot convert undefined or
     * null to object' en cuanto se escribe la primera letra. O sea que el buscador de esta
     * grilla **no funcionaba** y dejaba la pantalla en blanco. Es el mismo defecto que la
     * #34 arregló en `/usuarios`: las dos grillas salieron del mismo molde.
     *
     * `CONTAINS` es el `matchMode` que quita acentos y baja a minúsculas de los dos lados
     * (`FilterService.contains` → `ObjectUtils.removeAccents`), así que buscar 'mecanico'
     * encuentra 'Mecánico' sin escribir una línea para eso.
     *
     * `useMemo` es obligatorio: `DataTable` tiene un efecto con `[props.filters]` como
     * dependencia, así que un objeto nuevo en cada render lo haría llamar a `setState` en
     * cada render.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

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

                    {/*
                      * Criterio 5 de la #37: el mensaje vive en la pantalla —no en un toast
                      * que se va— y trae con qué reintentar. Mientras esté, la grilla queda
                      * vacía y lo dice: 'No hay roles cargados.' sería mentira.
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
                        value={roles}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['nombre', 'descripcion']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={errorDeCarga ? 'No se pudo leer la lista de roles.' : 'No hay roles cargados.'}
                        responsiveLayout="scroll"
                    >
                        <Column field="nombre" header="Rol" sortable style={{ width: '14rem' }} />
                        <Column field="descripcion" header="Descripción" sortable />
                        {/*
                          * Criterio 1: el total de permisos como número y ordenable. El
                          * resumen por módulo se queda al lado —es el que se lee de un
                          * vistazo y ya cumplía el criterio 2— pero no es lo que el criterio
                          * nombra, así que se suma la cuenta.
                          *
                          * `sortField` sobre una propiedad que no existe en el objeto no
                          * ordena, así que el orden va por el largo del arreglo con una
                          * `sortFunction`.
                          */}
                        <Column field="permisos" header="Permisos" body={columnaCantidadDePermisos} sortable sortFunction={ordenarPorCantidadDePermisos} style={{ width: '9rem' }} />
                        <Column header="Accesos" body={columnaAccesos} />
                        {/* Criterio 1: la cuenta la trae `sp_Roles_Listar` en la fila. */}
                        <Column field="usuariosAsignados" header="Usuarios" body={columnaUsuarios} sortable style={{ width: '9rem' }} />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '10rem' }} />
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

                            {/*
                              * En el alta el estado se elige acá. En la edición se muestra
                              * pero no se cambia: desde la #36 el estado tiene un solo
                              * camino —`PATCH /roles/:id/estado`, por
                              * `sp_Roles_CambiarEstado`— y es el botón de la fila, que
                              * además pide la confirmación del criterio 2. Dejarlo editable
                              * acá sería el segundo camino que la trampa 2 pide evitar.
                              *
                              * Acá vivía además `esMiUnicoRolAdministrador` (#23), que
                              * deshabilitaba el switch cuando desactivar el rol me dejaba
                              * sin las claves de administración. La regla del criterio 5 de
                              * la #36 es más estricta —prohíbe desactivar CUALQUIER rol
                              * propio, la imponga o no la pantalla— así que ese cálculo
                              * quedó sin alcance y se fue. La protección de la #23 sigue
                              * viva donde importa: `perderiaLaClave` y
                              * `bloqueaElDesmarcado` siguen impidiendo **desmarcar** las
                              * claves de administración del rol propio, que es un problema
                              * distinto y no lo cubre nada más.
                              */}
                            <div className="field col-12">
                                <label className="block">Estado</label>
                                <div className="flex align-items-center gap-2">
                                    <InputSwitch checked={activo} onChange={(e) => setActivo(e.value as boolean)} disabled={soloLectura || Boolean(editando)} />
                                    <span>{activo ? 'Activo' : 'Inactivo'}</span>
                                    {!soloLectura && editando && <small className="text-500">El estado se cambia con el botón de la fila.</small>}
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
