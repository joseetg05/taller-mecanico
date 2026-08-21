'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column, ColumnSortEvent } from 'primereact/column';
import { FilterMatchMode } from 'primereact/api';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputSwitch } from 'primereact/inputswitch';
import { MultiSelect } from 'primereact/multiselect';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { Password } from 'primereact/password';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { classNames } from 'primereact/utils';
import { Empleado, Rol, Usuario, UsuarioNuevo } from '@/types';
import { ErrorDeNegocio, ErrorHttp, empleadosService, rolesService, usuariosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSesion } from '../../../layout/context/sesioncontext';
import { CONFIRMAR_RESTABLECIMIENTO, LARGO_MINIMO_CONTRASENIA, MENSAJE_LARGO_MINIMO_CONTRASENIA, mensajeContraseniaTemporal } from '../../../data/contrasenia';
import { MENSAJE_CORREO_INVALIDO, MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    CONFIRMAR_CAMBIO_DE_ESTADO,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_GUARDADO_FALLIDO
} from '../../../data/usuarios';

type Formulario = UsuarioNuevo;
type Errores = Partial<Record<keyof Formulario, string>>;

const FORMULARIO_VACIO: Formulario = {
    usuario: '',
    correo: '',
    contrasenia: '',
    empleadoId: 0,
    rolesIds: [],
    activo: true
};

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Criterio 4: el mismo mensaje que devuelven la API y `sp_RolesXUsuarios_Asignar`. */
const SIN_ROLES = 'Debe asignar al menos un rol al usuario.';

/**
 * Qué mostrar cuando la operación falla (criterio 5 de la #32, la #33 y la #34).
 *
 * Sólo los mensajes que la API redacta para el usuario —los 4xx: el correo o el usuario
 * repetidos, los obligatorios, los roles inactivos, y desde la #33 el intento sobre uno
 * mismo— se muestran tal cual. Cualquier otra cosa —un 5xx, una caída de red— es el
 * literal del criterio, no el texto interno del servidor: `'Internal server error'` en un
 * toast no le dice nada a nadie.
 *
 * El `respaldo` lo elige quien llama —y es obligatorio— porque cada operación pide su
 * literal: el alta dice 'guardar' (#32), la edición 'actualizar' (#33) y la lectura de la
 * lista 'cargar' (#34).
 *
 * El modo mock lanza `ErrorDeNegocio` sin código HTTP y con los mismos mensajes que la
 * API, así que se muestran igual. Es el patrón de la #28 (`CambiarContraseniaDialog`).
 */
function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const UsuariosPage = () => {
    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [roles, setRoles] = useState<Rol[]>([]);
    const [empleados, setEmpleados] = useState<Empleado[]>([]);
    const [cargando, setCargando] = useState(true);
    /**
     * Por qué falló la lectura de la lista (criterio 5 de la #34), o `null` si no falló.
     *
     * Es estado y no un toast a propósito: mientras esté puesto, la grilla muestra el
     * mensaje con un botón que reintenta. Un toast se va solo y deja la pantalla vacía
     * diciendo 'No hay usuarios cargados.' — que es mentira, y es la trampa 5.
     */
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);
    const [filtro, setFiltro] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<Usuario | null>(null);
    const [formulario, setFormulario] = useState<Formulario>(FORMULARIO_VACIO);
    const [errores, setErrores] = useState<Errores>({});
    /**
     * Resumen del criterio 2 de la #32: el literal que pide el tiquete, arriba del
     * diálogo, como hace el login. Los mensajes por campo se conservan —son mejor
     * experiencia y ya funcionaban—: esto se suma, no los reemplaza (trampa 7).
     *
     * Sólo aparece cuando falta algo obligatorio. Un correo con formato inválido está
     * completo, así que ahí el mensaje del campo alcanza.
     */
    const [faltanObligatorios, setFaltanObligatorios] = useState(false);
    const [guardando, setGuardando] = useState(false);
    /**
     * La contraseña temporal recién generada (#29, criterio 2). Vive sólo en este
     * estado y sólo hasta que se cierra el diálogo: no se guarda, no se puede volver a
     * pedir y recargar la pantalla la pierde. Si el administrador la pierde, restablece
     * de nuevo.
     */
    const [temporal, setTemporal] = useState<{ usuario: string; contrasenia: string } | null>(null);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('usuarios');
    const soloLectura = !permisos.puedeEditar;
    const { usuario: usuarioLogueado, refrescar } = useSesion();

    /** Nadie puede desactivarse ni borrarse a sí mismo: se quedaría afuera del sistema. */
    const esUnoMismo = (usuario: Usuario) => usuario.id === usuarioLogueado?.id;

    /**
     * La grilla sólo necesita los usuarios: los roles de cada uno vienen dentro de la
     * fila (`usuario.roles`).
     *
     * Va sola y no junto a los catálogos a propósito. Antes las tres listas se pedían
     * en un mismo `Promise.all`, así que a quien tenía `usuarios/consultar` pero no
     * `roles/consultar` el 403 de los catálogos le tumbaba la carga entera y veía la
     * grilla vacía: la pantalla que sí podía ver no le mostraba nada.
     */
    const cargarUsuarios = async () => {
        setCargando(true);
        setErrorDeCarga(null);

        try {
            setUsuarios(await usuariosService.listar());
        } catch (error) {
            // Criterio 5 de la #34: el literal —o el mensaje que la API redactó para el
            // usuario, si es un 4xx— en la grilla, con reintento. Un 5xx no muestra el
            // texto interno del servidor. La lista se deja vacía en vez de conservar una
            // copia vieja: mostrar datos de hace un rato como si fueran los actuales es
            // peor que decir que no se pudo leer.
            setUsuarios([]);
            setErrorDeCarga(detalleDelFallo(error, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    };

    /**
     * Catálogos del diálogo de alta y edición. Sólo se piden si el usuario puede
     * editar: en modo lectura el diálogo no se abre nunca, y pedirlos igual sería un
     * 403 seguro — que además queda auditado en `Bitacoras` por el guard de la API.
     *
     * Cada uno se resuelve por separado y tolera su propio fallo: quedarse sin la lista
     * de empleados no tiene por qué esconder la de roles ni, sobre todo, la grilla.
     */
    const cargarCatalogos = async () => {
        const [listaRoles, listaEmpleados] = await Promise.all([rolesService.listar().catch(() => null), empleadosService.listar().catch(() => null)]);

        setRoles(listaRoles ?? []);
        setEmpleados(listaEmpleados ?? []);

        if (!listaRoles || !listaEmpleados) {
            toast.current?.show({
                severity: 'warn',
                summary: 'Alta y edición no disponibles',
                detail: 'No se pudieron cargar los roles o los empleados. Falta permiso de consulta sobre esos módulos.',
                life: 6000
            });
        }
    };

    useEffect(() => {
        cargarUsuarios();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Espera a que la sesión resuelva los permisos: hasta entonces no se sabe si el
    // diálogo va a hacer falta.
    useEffect(() => {
        if (!permisos.cargando && permisos.puedeEditar) {
            cargarCatalogos();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [permisos.cargando, permisos.puedeEditar]);

    const mostrarError = (error: unknown) => {
        const detalle = error instanceof ErrorDeNegocio ? error.message : MENSAJE_ERROR_INESPERADO;
        toast.current?.show({ severity: 'error', summary: 'Error', detail: detalle, life: 4000 });
    };

    /**
     * Sólo se ofrecen roles activos (criterio 1): uno desactivado no aporta permisos,
     * así que asignarlo no serviría de nada. Los que el usuario ya tenía se agregan
     * igual, para no perderlos sin querer al editar — es lo mismo que hace la grilla al
     * mostrarlos.
     */
    const rolesDisponibles = (() => {
        const activos = roles.filter((rol) => rol.activo);
        const yaAsignados = roles.filter((rol) => !rol.activo && formulario.rolesIds.includes(rol.id));

        return [...activos, ...yaAsignados].sort((a, b) => a.nombre.localeCompare(b.nombre));
    })();

    /**
     * Sólo se ofrecen empleados activos (criterio 1 de la #32): `Empleados.EstadoLaboral`
     * —que la entidad mapea como `activo`— dice si la persona sigue en el taller.
     *
     * El filtro va acá y no en `GET /api/empleados` a propósito: el endpoint lo consume
     * sólo esta pantalla, filtrarlo en la API lo dejaría inservible para cualquier otra
     * que necesite el catálogo completo (y para la futura pantalla de empleados), y
     * obligaría igual a exponer el inactivo de alguna forma para la edición.
     *
     * Y esa es la trampa: el empleado ya asignado se agrega aunque esté inactivo. Si no,
     * al editar el usuario de alguien que dejó el taller el `Dropdown` no tendría su
     * opción y el campo aparecería vacío — el mismo problema que ya resuelve
     * `rolesDisponibles`, diez líneas más arriba.
     */
    const empleadosDisponibles = (() => {
        const activos = empleados.filter((empleado) => empleado.activo);
        const yaAsignado = empleados.filter((empleado) => !empleado.activo && empleado.id === formulario.empleadoId);

        return [...activos, ...yaAsignado].sort((a, b) => a.nombre.localeCompare(b.nombre));
    })();

    /* --- diálogo --- */

    const abrirNuevo = () => {
        setEditando(null);
        setFormulario({ ...FORMULARIO_VACIO, rolesIds: [] });
        setErrores({});
        setFaltanObligatorios(false);
        setDialogoVisible(true);
    };

    const abrirEdicion = (usuario: Usuario) => {
        setEditando(usuario);
        // Campo por campo y no `{...usuario}`: la entidad trae `id` (y mañana puede traer
        // más cosas) que la API rechaza en el payload de actualización.
        // La contraseña nunca se precarga: vacía significa "no cambiar".
        setFormulario({
            usuario: usuario.usuario,
            correo: usuario.correo,
            contrasenia: '',
            empleadoId: usuario.empleadoId,
            rolesIds: usuario.roles.map((rol) => rol.id),
            activo: usuario.activo
        });
        setErrores({});
        setFaltanObligatorios(false);
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setErrores({});
        setFaltanObligatorios(false);
    };

    const cambiar = <C extends keyof Formulario>(campo: C, valor: Formulario[C]) => {
        setFormulario((previo) => ({ ...previo, [campo]: valor }));
        setErrores((previos) => ({ ...previos, [campo]: undefined }));
        setFaltanObligatorios(false);
    };

    const validar = (): boolean => {
        const nuevos: Errores = {};
        // Los campos que están vacíos, que son los que el criterio 2 resume con su
        // literal. El formato inválido no cuenta: el campo está completo.
        const vacios: (keyof Formulario)[] = [];

        if (!formulario.usuario.trim()) {
            nuevos.usuario = 'El usuario es obligatorio.';
            vacios.push('usuario');
        }

        if (!formulario.empleadoId) {
            nuevos.empleadoId = 'Seleccioná un empleado.';
            vacios.push('empleadoId');
        }

        if (!formulario.correo.trim()) {
            nuevos.correo = 'El correo es obligatorio.';
            vacios.push('correo');
        } else if (!FORMATO_CORREO.test(formulario.correo.trim())) {
            nuevos.correo = MENSAJE_CORREO_INVALIDO;
        }

        // En edición se permite dejarla vacía para conservar la actual.
        if (!editando && !formulario.contrasenia) {
            nuevos.contrasenia = 'La contraseña es obligatoria.';
            vacios.push('contrasenia');
        } else if (formulario.contrasenia && formulario.contrasenia.length < LARGO_MINIMO_CONTRASENIA) {
            // El mínimo subió de 6 a 8 en la #28 y vale para todo el proyecto.
            nuevos.contrasenia = MENSAJE_LARGO_MINIMO_CONTRASENIA;
        }

        // Criterio 4: sin roles el usuario no podría ni entrar al sistema.
        if (formulario.rolesIds.length === 0) {
            nuevos.rolesIds = SIN_ROLES;
            vacios.push('rolesIds');
        }

        setErrores(nuevos);
        setFaltanObligatorios(vacios.length > 0);

        return Object.keys(nuevos).length === 0;
    };

    const guardar = async () => {
        if (!validar()) {
            return;
        }

        setGuardando(true);

        try {
            const datos: Formulario = {
                usuario: formulario.usuario.trim(),
                correo: formulario.correo.trim(),
                contrasenia: formulario.contrasenia,
                empleadoId: formulario.empleadoId,
                rolesIds: formulario.rolesIds,
                activo: formulario.activo
            };

            if (editando) {
                const cambios: Partial<Formulario> = { ...datos };

                if (!cambios.contrasenia) {
                    delete cambios.contrasenia;
                }

                const actualizado = await usuariosService.actualizar(editando.id, cambios);
                setUsuarios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));

                // Si me edité a mí mismo puedo haber cambiado de roles: hay que releer la sesión.
                if (esUnoMismo(actualizado)) {
                    await refrescar();
                }
            } else {
                const creado = await usuariosService.crear(datos);
                setUsuarios((previos) => [...previos, creado]);
            }

            // Criterio 4 de la #32: el literal es el mensaje del alta, con el nombre
            // como detalle. La edición conserva el suyo, que este tiquete no toca.
            toast.current?.show({
                severity: 'success',
                summary: editando ? 'Usuario actualizado' : MENSAJE_ALTA_EXITOSA,
                detail: datos.usuario,
                life: 3000
            });

            cerrarDialogo();
        } catch (error) {
            /*
             * El literal cuando el fallo no trae un mensaje redactado para el usuario:
             * el del alta (#32, criterio 5) o el de la edición (#33, criterio 5), que no
             * son el mismo texto.
             *
             * Y el diálogo **sigue abierto con lo que se escribió**, también al editar.
             * La #33 pide "mantener los valores originales en pantalla" y la #32 pedía
             * "conservar los datos ingresados": se resuelve a favor de lo ingresado.
             * Descartar lo que la persona acaba de escribir porque el servidor falló es
             * hostil, y los valores originales siguen visibles en la grilla de atrás —
             * intactos, porque la actualización no se aplicó. Cancelar los recupera.
             */
            toast.current?.show({
                severity: 'error',
                summary: 'Error',
                detail: detalleDelFallo(error, editando ? MENSAJE_ACTUALIZACION_FALLIDA : MENSAJE_GUARDADO_FALLIDO),
                life: 4000
            });
        } finally {
            setGuardando(false);
        }
    };

    /* --- acciones de la grilla --- */

    const cambiarEstado = async (usuario: Usuario) => {
        try {
            const actualizado = await usuariosService.cambiarEstado(usuario.id, !usuario.activo);
            setUsuarios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
            toast.current?.show({
                severity: 'success',
                summary: actualizado.activo ? 'Usuario activado' : 'Usuario desactivado',
                detail: actualizado.usuario,
                life: 3000
            });
        } catch (error) {
            // El rechazo del criterio 4 llega como 400 con su literal, así que se muestra
            // tal cual; un 5xx cae en el mensaje de la actualización y no en el texto
            // interno del servidor.
            toast.current?.show({ severity: 'error', summary: 'Error', detail: detalleDelFallo(error, MENSAJE_ACTUALIZACION_FALLIDA), life: 4000 });
        }
    };

    /**
     * Criterio 2 de la #33: el cambio de estado pide confirmación con el literal del
     * tiquete, igual que el borrado (#24) y el restablecimiento (#29).
     *
     * Un solo texto para activar y para desactivar —el criterio pide un literal— y todo
     * el trabajo dentro de `accept`: cancelar no dispara nada, que es la mitad del
     * criterio que es fácil olvidar.
     */
    const confirmarCambioDeEstado = (usuario: Usuario) => {
        confirmDialog({
            message: CONFIRMAR_CAMBIO_DE_ESTADO,
            header: usuario.activo ? 'Desactivar usuario' : 'Activar usuario',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: usuario.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            accept: () => cambiarEstado(usuario)
        });
    };

    /**
     * Restablecimiento administrativo (#29). Confirmación con el texto literal del
     * criterio 1 y, al volver, la temporal en un diálogo que se lee con calma: un toast
     * de tres segundos no alcanza para algo que no se puede volver a ver.
     */
    const confirmarRestablecer = (usuario: Usuario) => {
        confirmDialog({
            message: CONFIRMAR_RESTABLECIMIENTO,
            header: 'Restablecer contraseña',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Restablecer',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    const { contraseniaTemporal } = await usuariosService.restablecerContrasenia(usuario.id);
                    setTemporal({ usuario: usuario.usuario, contrasenia: contraseniaTemporal });
                } catch (error) {
                    mostrarError(error);
                }
            }
        });
    };

    const confirmarEliminar = (usuario: Usuario) => {
        confirmDialog({
            message: `¿Eliminar al usuario "${usuario.usuario}"? Esta acción no se puede deshacer.`,
            header: 'Confirmar eliminación',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Eliminar',
            rejectLabel: 'Cancelar',
            acceptClassName: 'p-button-danger',
            accept: async () => {
                try {
                    await usuariosService.eliminar(usuario.id);
                    setUsuarios((previos) => previos.filter((item) => item.id !== usuario.id));
                    toast.current?.show({ severity: 'success', summary: 'Usuario eliminado', detail: usuario.usuario, life: 3000 });
                } catch (error) {
                    mostrarError(error);
                }
            }
        });
    };

    /* --- render --- */

    /** Varios roles por usuario (RF-009): se muestran como chips, no como un solo nombre. */
    /**
     * El texto que se ve en la celda de Roles, y por el que se ordena (criterio 3 de la
     * #34).
     *
     * `roles` es un arreglo, así que ordenar por él exige elegir un criterio. Se eligió
     * **el texto que se muestra**, y no la cantidad de roles ni el primero alfabético,
     * porque es lo único que la persona que hace clic en el encabezado puede ver: con
     * cualquiera de los otros dos, dos filas idénticas en pantalla aparecerían separadas
     * sin explicación. Como los nombres ya vienen ordenados de la API, esto agrupa además
     * a los usuarios que tienen el mismo conjunto de roles.
     *
     * Los que no tienen ninguno quedan primeros al ordenar ascendente: su texto es vacío.
     */
    const textoDeRoles = (usuario: Usuario) => usuario.roles.map((rol) => rol.nombre).join(', ');

    /**
     * `sortFunction` y no `sortField`: no hay un campo plano por el que ordenar, y
     * agregarle uno derivado a la entidad sólo para la grilla ensuciaría el contrato con
     * la API. `localeCompare` para que los acentos ordenen como espera un lector en
     * español.
     */
    const ordenarPorRoles = (evento: ColumnSortEvent) => {
        const orden = evento.order ?? 1;

        return [...((evento.data as Usuario[]) ?? [])].sort((a, b) => orden * textoDeRoles(a).localeCompare(textoDeRoles(b)));
    };

    const columnaRoles = (usuario: Usuario) => {
        if (usuario.roles.length === 0) {
            return <span className="text-500">Sin roles</span>;
        }

        return (
            <div className="flex flex-wrap gap-1">
                {usuario.roles.map((rol) => (
                    <Tag key={rol.id} value={rol.nombre} severity="info" />
                ))}
            </div>
        );
    };

    /**
     * Último acceso en hora local (criterio 2 de la #31). El valor llega en ISO con `Z`,
     * así que `toLocaleString` hace la conversión al huso del navegador: mostrarlo sin
     * convertir daría la hora de la base, que guarda en UTC.
     *
     * `'Nunca'` cuando nunca ingresó. El texto es de la vista: el campo sigue siendo
     * `null`, que es lo que ordena bien (criterio 3).
     */
    const columnaUltimoAcceso = (usuario: Usuario) => {
        if (!usuario.ultimoAcceso) {
            return <span className="text-500">Nunca</span>;
        }

        return <span>{new Date(usuario.ultimoAcceso).toLocaleString()}</span>;
    };

    const columnaEstado = (usuario: Usuario) => <Tag value={usuario.activo ? 'Activo' : 'Inactivo'} severity={usuario.activo ? 'success' : 'danger'} />;

    const columnaAcciones = (usuario: Usuario) => (
        <div className="flex gap-2 justify-content-end">
            <Button
                icon={soloLectura ? 'pi pi-eye' : 'pi pi-pencil'}
                rounded
                text
                tooltip={soloLectura ? 'Ver' : 'Editar'}
                tooltipOptions={{ position: 'top' }}
                onClick={() => abrirEdicion(usuario)}
            />
            {!soloLectura && !esUnoMismo(usuario) && (
                <>
                    <Button
                        icon={usuario.activo ? 'pi pi-ban' : 'pi pi-check'}
                        rounded
                        text
                        severity={usuario.activo ? 'warning' : 'success'}
                        tooltip={usuario.activo ? 'Desactivar' : 'Activar'}
                        tooltipOptions={{ position: 'top' }}
                        onClick={() => confirmarCambioDeEstado(usuario)}
                    />
                    {/* Criterio 4 de la #29: la opción sólo se ve con permiso de edición, y
                        sobre uno mismo no se ofrece — para eso está 'Cambiar contraseña' (#28). */}
                    <Button
                        icon="pi pi-key"
                        rounded
                        text
                        severity="help"
                        tooltip="Restablecer contraseña"
                        tooltipOptions={{ position: 'top' }}
                        onClick={() => confirmarRestablecer(usuario)}
                    />
                    <Button icon="pi pi-trash" rounded text severity="danger" tooltip="Eliminar" tooltipOptions={{ position: 'top' }} onClick={() => confirmarEliminar(usuario)} />
                </>
            )}
        </div>
    );

    const encabezado = (
        <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
            <div className="flex align-items-center gap-2">
                <h5 className="m-0">Usuarios</h5>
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
     * El buscador (criterio 2 de la #34), como entrada `global` de `filters` y no con la
     * prop `globalFilter`.
     *
     * No es cosmético: con `globalFilter` a secas y sin `filters`, `DataTable` llama a
     * `getActiveFilters(undefined)` y la pantalla se cae con 'Cannot convert undefined or
     * null to object' en cuanto se escribe la primera letra. Así que el buscador de esta
     * grilla **no funcionaba**; pasar el filtro por `filters` es lo que lo arregla.
     *
     * `CONTAINS` es el `matchMode` que quita acentos y baja a minúsculas de los dos lados
     * (`FilterService.contains` → `ObjectUtils.removeAccents`), que es la mitad del
     * criterio que no hay que escribir: buscar 'mecanico' encuentra 'Mecánico'.
     *
     * `useMemo` es obligatorio: `DataTable` tiene un efecto con `[props.filters]` como
     * dependencia, así que un objeto nuevo en cada render lo haría llamar a `setState` en
     * cada render.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const claseCampo = (campo: keyof Formulario) => classNames('w-full', { 'p-invalid': errores[campo] });
    /** En modo lectura no hay nada obligatorio, así que el asterisco sobra. */
    const obligatorio = soloLectura ? '' : ' *';
    const mensaje = (campo: keyof Formulario) => errores[campo] && <small className="p-error block mt-1">{errores[campo]}</small>;

    const pieDelDialogo = (
        <div className="flex justify-content-end gap-2">
            <Button label={soloLectura ? 'Cerrar' : 'Cancelar'} severity="secondary" outlined onClick={cerrarDialogo} disabled={guardando} />
            {!soloLectura && <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />}
        </div>
    );

    const tituloDelDialogo = soloLectura ? 'Detalle del usuario' : editando ? 'Editar usuario' : 'Nuevo usuario';

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

                    {/*
                      * Criterio 5 de la #34: el mensaje vive en la pantalla —no en un toast
                      * que se va— y trae con qué reintentar. Mientras esté, la grilla queda
                      * vacía y lo dice: 'No hay usuarios cargados.' sería mentira.
                      */}
                    {errorDeCarga && (
                        <Message
                            severity="error"
                            className="w-full mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center justify-content-between gap-3 w-full">
                                    <span>{errorDeCarga}</span>
                                    <Button label="Reintentar" icon="pi pi-refresh" size="small" onClick={cargarUsuarios} loading={cargando} />
                                </div>
                            }
                        />
                    )}

                    <DataTable
                        value={usuarios}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['usuario', 'nombre', 'correo']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={errorDeCarga ? 'No se pudo leer la lista de usuarios.' : 'No hay usuarios cargados.'}
                        responsiveLayout="scroll"
                    >
                        <Column field="usuario" header="Usuario" sortable />
                        {/* `Usuarios` no tiene columna de nombre: la API lo trae de `Empleados.Nombre`. */}
                        <Column field="nombre" header="Empleado" sortable />
                        <Column field="correo" header="Correo" sortable />
                        {/*
                          * Ordenable por el texto de la celda; ver `textoDeRoles`.
                          *
                          * `field="roles"` hace falta aunque el orden lo resuelva
                          * `sortFunction`: `DataTable` identifica la columna que se está
                          * ordenando buscando la que tenga ese `field`, y sin él no encuentra
                          * la `sortFunction` — el clic en el encabezado no haría nada.
                          */}
                        <Column field="roles" header="Roles" body={columnaRoles} sortable sortFunction={ordenarPorRoles} />
                        {/*
                          * Ordena por `ultimoAcceso` —el ISO real— y no por el texto que
                          * muestra `body`. Con el campo en `null`, el `nullSortOrder = 1`
                          * de PrimeReact deja a los que nunca ingresaron al final en los
                          * dos sentidos, que es el criterio 3.
                          */}
                        <Column field="ultimoAcceso" header="Último acceso" sortable body={columnaUltimoAcceso} style={{ minWidth: '11rem' }} />
                        <Column header="Estado" sortable sortField="activo" body={columnaEstado} style={{ width: '8rem' }} />
                        <Column body={columnaAcciones} style={{ width: '10rem' }} />
                    </DataTable>

                    <Dialog visible={dialogoVisible} onHide={cerrarDialogo} header={tituloDelDialogo} footer={pieDelDialogo} modal style={{ width: '32rem' }} breakpoints={{ '640px': '95vw' }} draggable={false}>
                        {/* Criterio 2 de la #32: el literal como resumen, sin quitar los mensajes por campo. */}
                        {faltanObligatorios && <Message severity="error" text={MENSAJE_CAMPOS_OBLIGATORIOS} className="w-full mt-2" />}

                        <div className="formgrid grid pt-2">
                            <div className="field col-12 md:col-6">
                                <label htmlFor="usuario">Usuario{obligatorio}</label>
                                <InputText id="usuario" value={formulario.usuario} onChange={(e) => cambiar('usuario', e.target.value)} className={claseCampo('usuario')} disabled={soloLectura} autoFocus />
                                {mensaje('usuario')}
                            </div>

                            <div className="field col-12 md:col-6">
                                <label htmlFor="empleado">Empleado{obligatorio}</label>
                                <Dropdown
                                    inputId="empleado"
                                    value={formulario.empleadoId}
                                    options={empleadosDisponibles}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    onChange={(e) => cambiar('empleadoId', e.value)}
                                    placeholder="Seleccioná un empleado"
                                    filter
                                    className={claseCampo('empleadoId')}
                                    disabled={soloLectura}
                                />
                                {mensaje('empleadoId')}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="correo">Correo{obligatorio}</label>
                                <InputText id="correo" value={formulario.correo} onChange={(e) => cambiar('correo', e.target.value)} className={claseCampo('correo')} disabled={soloLectura} />
                                {mensaje('correo')}
                            </div>

                            {!soloLectura && (
                                <div className="field col-12 md:col-6">
                                    <label htmlFor="contrasenia">Contraseña {editando ? '' : '*'}</label>
                                    <Password
                                        inputId="contrasenia"
                                        value={formulario.contrasenia}
                                        onChange={(e) => cambiar('contrasenia', e.target.value)}
                                        toggleMask
                                        feedback={false}
                                        className={claseCampo('contrasenia')}
                                        inputClassName="w-full"
                                        placeholder={editando ? 'Dejar vacío para no cambiarla' : ''}
                                    />
                                    {mensaje('contrasenia')}
                                </div>
                            )}

                            {/* Ancho completo: con varios roles los chips no entran en media fila. */}
                            <div className="field col-12">
                                <label htmlFor="roles">Roles{obligatorio}</label>
                                <MultiSelect
                                    inputId="roles"
                                    value={formulario.rolesIds}
                                    options={rolesDisponibles}
                                    optionLabel="nombre"
                                    optionValue="id"
                                    onChange={(e) => cambiar('rolesIds', e.value as number[])}
                                    placeholder="Seleccioná uno o varios roles"
                                    display="chip"
                                    filter
                                    showSelectAll={false}
                                    className={claseCampo('rolesIds')}
                                    disabled={soloLectura}
                                />
                                {mensaje('rolesIds')}
                            </div>

                            <div className="field col-12">
                                <label htmlFor="activo" className="block">
                                    Estado
                                </label>
                                <div className="flex align-items-center gap-2">
                                    <InputSwitch inputId="activo" checked={formulario.activo} onChange={(e) => cambiar('activo', e.value as boolean)} disabled={soloLectura} />
                                    <span>{formulario.activo ? 'Activo' : 'Inactivo'}</span>
                                </div>
                            </div>
                        </div>
                    </Dialog>

                    {/*
                     * Criterio 2 de la #29: la temporal se muestra UNA sola vez, con el
                     * texto literal, en algo que se pueda leer y copiar con calma. Al
                     * cerrar se pierde: no hay dónde volver a buscarla.
                     */}
                    <Dialog
                        visible={temporal !== null}
                        onHide={() => setTemporal(null)}
                        header={`Contraseña temporal de "${temporal?.usuario ?? ''}"`}
                        modal
                        style={{ width: '30rem' }}
                        breakpoints={{ '640px': '95vw' }}
                        draggable={false}
                        footer={<Button label="Listo, la anoté" icon="pi pi-check" onClick={() => setTemporal(null)} />}
                    >
                        <p className="mt-0">{mensajeContraseniaTemporal(temporal?.contrasenia ?? '')}</p>
                        <div className="flex align-items-center gap-2">
                            <InputText value={temporal?.contrasenia ?? ''} readOnly className="w-full font-bold" onFocus={(e) => e.target.select()} />
                            <Button
                                icon="pi pi-copy"
                                tooltip="Copiar"
                                tooltipOptions={{ position: 'top' }}
                                onClick={() => {
                                    void navigator.clipboard?.writeText(temporal?.contrasenia ?? '');
                                    toast.current?.show({ severity: 'info', summary: 'Copiada', life: 2000 });
                                }}
                            />
                        </div>
                        <small className="text-500">El usuario deberá definir una contraseña nueva la próxima vez que ingrese.</small>
                    </Dialog>
                </div>
            </div>
        </div>
    );
};

export default UsuariosPage;
