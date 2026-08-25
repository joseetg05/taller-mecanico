'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Empleado, PuestoDeEmpleado, TipoIdentificacion } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_PUESTO_CATALOGO,
    AVISO_SOLO_MECANICOS,
    AVISO_SUSPENDIDO_PENDIENTE,
    AVISO_USUARIO_ACTIVO,
    CONFIRMAR_CAMBIO_ESTADO_LABORAL,
    DETALLE_CAMBIO_ESTADO_LABORAL,
    esMecanico,
    ETIQUETA_SOLO_LECTURA,
    ETIQUETA_SOLO_MECANICOS,
    MENSAJE_ACCESO_DESACTIVADO,
    MENSAJE_ACCESO_NO_DESACTIVADO,
    MENSAJE_ACTUALIZACION_EXITOSA,
    MENSAJE_ACTUALIZACION_FALLIDA,
    MENSAJE_CARGA_EMPLEADOS_FALLIDA,
    AVISO_VINCULO_NO_DISPONIBLE,
    ESTADO_LABORAL,
    LARGOS_DE_EMPLEADO,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_EMPLEADOS,
    MENSAJE_MOTIVO_REQUERIDO,
    SITUACIONES_LABORALES,
    AVISO_SITUACION_EN_BITACORA
} from '../../../data/empleados';
import { ErrorDeNegocio, ErrorHttp, empleadosService, tiposIdentificacionesService, usuariosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/*
 * Sólo la fecha, sin desplazarla por la zona horaria del navegador: `new Date(iso)` interpreta un
 * ISO sin hora local como medianoche UTC, y `toLocaleDateString` la vuelve a convertir a la zona
 * del navegador — en cualquier zona detrás de UTC (Costa Rica, UTC-6) eso muestra el día anterior.
 * Mismo arreglo ya usado en `garantias/page.tsx` (`deDia`), aplicado acá con el mismo criterio:
 * tomar el año/mes/día tal cual vienen y construir la fecha en hora local, sin pasar por UTC.
 */
const enFecha = (iso: string | null | undefined): string => {
    if (!iso) return '—';
    const [anio, mes, dia] = iso.slice(0, 10).split('-').map(Number);
    return new Date(anio, mes - 1, dia).toLocaleDateString('es-CR');
};

/**
 * Empleados (#73).
 *
 * El módulo existía **a medias**: cuatro filas en la tabla —tres mecánicos que el #49 sembró para poder
 * probar las citas—, un `GET` que leía por repositorio y **ninguna clave de permiso propia**. Esta
 * pantalla lo estrena de verdad.
 *
 * Dos cosas que conviene saber antes de tocarla:
 *
 * - **`Puesto` es una FK contra `PuestosEmpleados`** (alineación con el esquema oficial del hosting,
 *   fase 2): antes era texto libre y `Especialidad` no existe en el esquema oficial. El formulario usa
 *   el catálogo real, cerrado, no una lista de sugerencias.
 * - **El «usuario asociado» del criterio 1 no se puede vincular desde acá hoy**: `Usuarios.EmpleadoID`
 *   es `NOT NULL`, así que no existe ningún usuario libre. El aviso lo dice en vez de ofrecer un
 *   desplegable que siempre falla.
 */
const EmpleadosPage = () => {
    const [empleados, setEmpleados] = useState<Empleado[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);
    const [puestos, setPuestos] = useState<PuestoDeEmpleado[]>([]);
    /**
     * Catálogo de tipos de identificación (#198), FK obligatoria en `Empleados` desde ese tiquete —
     * el mismo que ya usan clientes y proveedores. Este formulario no lo tenía: revisión general en
     * vivo posterior al bloque #121-#136, ver `docs/REVISION-GENERAL-HALLAZGOS.md`.
     */
    const [tiposIdentificacion, setTiposIdentificacion] = useState<TipoIdentificacion[]>([]);

    /* #74: `null` = alta; con empleado = edición precargada. Un solo diálogo, dos modos. */
    const [editando, setEditando] = useState<Empleado | null>(null);
    const [cambiandoEstado, setCambiandoEstado] = useState(false);
    /* #74, decisión de la ronda de dudas: la baja pide situación y motivo, y los dos van a la bitácora. */
    const [desactivarDe, setDesactivarDe] = useState<Empleado | null>(null);
    const [situacionElegida, setSituacionElegida] = useState<string>(SITUACIONES_LABORALES[0].valor);
    const [motivoBaja, setMotivoBaja] = useState('');
    const [errorMotivo, setErrorMotivo] = useState<string | null>(null);

    /* #75: los dos filtros del criterio 3. El de puesto se arma con el catálogo real. */
    const [puestoFiltrado, setPuestoFiltrado] = useState<string | null>(null);
    const [soloMecanicos, setSoloMecanicos] = useState(false);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [identificacion, setIdentificacion] = useState('');
    const [nombre, setNombre] = useState('');
    const [puestoEmpleadoId, setPuestoEmpleadoId] = useState<number | null>(null);
    const [tipoIdentificacionId, setTipoIdentificacionId] = useState<number | null>(null);
    const [telefono, setTelefono] = useState('');
    const [correo, setCorreo] = useState('');
    const [direccion, setDireccion] = useState('');
    const [fechaContratacion, setFechaContratacion] = useState<Date | null>(null);
    const [errores, setErrores] = useState<{ identificacion?: string; nombre?: string; puesto?: string; tipoIdentificacion?: string; fechaContratacion?: string }>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('empleados');
    /*
     * Criterio 4 del #75: «administrar» son las claves de escritura. Con ninguna, la pantalla queda de
     * lectura y lo dice; la de estado (`empleados/desactivar`) es la que usa el #74.
     */
    const puedeRegistrar = permisos.tiene('empleados/registrar');
    const puedeModificar = permisos.tiene('empleados/modificar');
    const puedeCambiarEstado = permisos.tiene('empleados/desactivar');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setEmpleados(await empleadosService.listar());
            setErrorDeCarga(null);
        } catch (excepcion) {
            setEmpleados([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_EMPLEADOS_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /**
     * El catálogo de puestos (§2.d, fase 2 de la alineación con el esquema oficial).
     *
     * Es un catálogo cerrado, no valores «ya usados»: alcanza con pedirlo una sola vez al montar la
     * pantalla, a diferencia de la versión anterior que lo recargaba en cada apertura del diálogo
     * porque los valores eran texto libre y podían cambiar.
     */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const datos = await empleadosService.listarPuestos();

                if (vivo) {
                    setPuestos(datos);
                }
            } catch {
                /* Sin el catálogo el desplegable queda vacío; el formulario lo dice al validar. */
                if (vivo) {
                    setPuestos([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /** Mismo patrón que el catálogo de puestos, para `tipoIdentificacionId` (#198). */
    useEffect(() => {
        let vivo = true;

        const traer = async () => {
            try {
                const datos = await tiposIdentificacionesService.listar();

                if (vivo) {
                    setTiposIdentificacion(datos.filter((tipo) => tipo.activo));
                }
            } catch {
                if (vivo) {
                    setTiposIdentificacion([]);
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, []);

    /*
     * §11.1 de la guía: la búsqueda de un `DataTable` va con la prop `filters` y una entrada `global`,
     * envuelta en `useMemo`. Con `globalFilter` a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    /**
     * Criterio 3 del #75: los dos filtros, **antes** de la grilla.
     *
     * Van en el cliente igual que el buscador: la lista de empleados es chica y filtrar en el servidor
     * obligaría a recargar por cada clic. El buscador del criterio 2 lo hace `FilterService.contains`
     * de PrimeReact, que aplica `removeAccents` de los dos lados —así `jose` encuentra `José` gratis—;
     * en SQL Server eso dependería del *collation*, que no controlamos.
     */
    const visibles = useMemo(
        () =>
            empleados
                .filter((empleado) => !puestoFiltrado || empleado.puesto === puestoFiltrado)
                .filter((empleado) => !soloMecanicos || esMecanico(empleado)),
        [empleados, puestoFiltrado, soloMecanicos]
    );

    /*
     * Los **tres estados de grilla** distinguidos: la carga que falló no dice lo mismo que «no hay
     * empleados», y ninguna de las dos dice lo mismo que «tu filtro no encontró nada».
     */
    const hayFiltroActivo = Boolean(filtro.trim() || puestoFiltrado || soloMecanicos);
    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : hayFiltroActivo ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_EMPLEADOS;

    /**
     * Criterio 1 del #74: **precargar**.
     *
     * El mismo diálogo sirve para alta y edición porque los campos son los mismos; lo que cambia es el
     * `PATCH` parcial —sólo se manda lo que el usuario tocó— y que el estado laboral **no está acá**:
     * tiene su propio botón, como en usuarios y clientes.
     */
    const abrirEdicion = (empleado: Empleado) => {
        setEditando(empleado);
        setIdentificacion(empleado.identificacion);
        setNombre(empleado.nombre);
        setPuestoEmpleadoId(empleado.puestoEmpleadoId);
        setTipoIdentificacionId(empleado.tipoIdentificacionId);
        setTelefono(empleado.telefono ?? '');
        setCorreo(empleado.correo ?? '');
        setDireccion(empleado.direccion ?? '');
        setFechaContratacion(empleado.fechaContratacion ? new Date(empleado.fechaContratacion) : null);
        setErrores({});
        setDialogoVisible(true);
    };

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setEditando(null);
        setIdentificacion('');
        setNombre('');
        setPuestoEmpleadoId(null);
        setTipoIdentificacionId(null);
        setTelefono('');
        setCorreo('');
        setDireccion('');
        setFechaContratacion(null);
        setErrores({});
    };

    /** Criterios 2, 3 y 5. Las validaciones son **espejo** de las del procedimiento. */
    const guardar = async () => {
        const nuevos: typeof errores = {};

        if (!identificacion.trim()) {
            nuevos.identificacion = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!nombre.trim()) {
            nuevos.nombre = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* `PuestoEmpleadoID` es FK obligatoria (§2.b, fase 2 de la alineación con el esquema oficial). */
        if (!puestoEmpleadoId) {
            nuevos.puesto = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* `TipoIdentificacionID` es FK obligatoria desde el #198. */
        if (!tipoIdentificacionId) {
            nuevos.tipoIdentificacion = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* NOT NULL en el esquema oficial (CH_Empleados_FechaContratacion: no puede ser futura). */
        if (!fechaContratacion) {
            nuevos.fechaContratacion = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        if (Object.keys(nuevos).length > 0) {
            return;
        }

        setGuardando(true);

        /*
         * En edición se manda **todo el formulario**, no un diff calculado: el usuario ve los campos
         * llenos y espera que lo que ve sea lo que queda. Los opcionales vacíos viajan como `''`, que la
         * API traduce a «borrar» —por eso el `PATCH` es parcial pero el formulario no lo es—.
         */
        if (editando) {
            try {
                const actualizado = await empleadosService.actualizar(editando.id, {
                    identificacion: identificacion.trim(),
                    nombre: nombre.trim(),
                    puestoEmpleadoId: puestoEmpleadoId ?? undefined,
                    tipoIdentificacionId: tipoIdentificacionId ?? undefined,
                    telefono: telefono.trim(),
                    correo: correo.trim(),
                    direccion: direccion.trim(),
                    fechaContratacion: (fechaContratacion as Date).toISOString().slice(0, 10)
                });

                toast.current?.show({ severity: 'success', summary: MENSAJE_ACTUALIZACION_EXITOSA, detail: actualizado.nombre, life: 4000 });
                cerrarDialogo();
                await cargar();
            } catch (excepcion) {
                /* Criterio 5: el literal, y **los valores originales intactos** —no se cierra el diálogo—. */
                toast.current?.show({ severity: 'error', summary: MENSAJE_ACTUALIZACION_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
            } finally {
                setGuardando(false);
            }

            return;
        }

        try {
            const creado = await empleadosService.crear({
                identificacion: identificacion.trim(),
                nombre: nombre.trim(),
                puestoEmpleadoId: puestoEmpleadoId as number,
                tipoIdentificacionId: tipoIdentificacionId as number,
                telefono: telefono.trim() || undefined,
                correo: correo.trim() || undefined,
                direccion: direccion.trim() || undefined,
                /* Sólo la fecha: la columna es `date`, no `datetime2`. */
                fechaContratacion: (fechaContratacion as Date).toISOString().slice(0, 10)
            });

            toast.current?.show({ severity: 'success', summary: MENSAJE_ALTA_EXITOSA, detail: creado.nombre, life: 4000 });
            cerrarDialogo();
            await cargar();
        } catch (excepcion) {
            /* Criterio 3: el 409 llega con su literal y **el formulario no se cierra**. */
            toast.current?.show({ severity: 'error', summary: MENSAJE_ALTA_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setGuardando(false);
        }
    };

    /**
     * Criterios 2, 3 y 4 del #74.
     *
     * La confirmación lleva **el literal exacto** del criterio 2 y explica qué implica: un inactivo deja
     * de ofrecerse para trabajo nuevo pero **conserva sus asignaciones anteriores**.
     *
     * Y si la API avisa que el empleado tiene usuario activo, se pregunta lo del criterio 4 **en un
     * segundo diálogo** y se llama al endpoint de usuarios del #33. No se duplica esa lógica: ahí vive
     * la regla de que nadie puede desactivarse a sí mismo, y si eso falla se muestra su mensaje.
     */
    /**
     * El cambio de estado laboral, en un solo lugar para los dos caminos.
     *
     * Activar no pide nada; **desactivar exige situación y motivo** (decisión de la ronda de dudas sobre
     * el #74): `EstadoLaboral` es un `bit`, así que «Inactivo» y «Suspendido» se guardan igual y sin ese
     * texto en la bitácora no queda forma de separarlos después.
     */
    const aplicarCambioDeEstado = async (empleado: Empleado, activo: boolean, situacion?: string, motivo?: string) => {
        setCambiandoEstado(true);

        try {
            const resultado = await empleadosService.cambiarEstadoLaboral(empleado.id, activo, situacion, motivo);
            setEmpleados((previos) => previos.map((item) => (item.id === resultado.empleado.id ? resultado.empleado : item)));
            setDesactivarDe(null);

            /* Criterio 4: sólo cuando queda **inactivo** y tiene usuario activo. */
            if (!resultado.empleado.activo && resultado.tieneUsuarioActivo && resultado.usuarioId) {
                confirmDialog({
                    message: AVISO_USUARIO_ACTIVO,
                    header: 'Acceso al sistema',
                    icon: 'pi pi-exclamation-triangle',
                    acceptLabel: 'Desactivar acceso',
                    rejectLabel: 'Conservar acceso',
                    style: { maxWidth: '32rem' },
                    accept: async () => {
                        try {
                            await usuariosService.cambiarEstado(resultado.usuarioId!, false);
                            toast.current?.show({ severity: 'success', summary: MENSAJE_ACCESO_DESACTIVADO, detail: resultado.nombreUsuario ?? '', life: 4000 });
                            await cargar();
                        } catch (excepcion) {
                            /*
                             * Acá cae, entre otros, el «no puede desactivarse a sí mismo» del #33. Se
                             * muestra su mensaje en vez de dejar el diálogo colgado.
                             */
                            toast.current?.show({
                                severity: 'error',
                                summary: MENSAJE_ACCESO_NO_DESACTIVADO,
                                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                                life: 8000
                            });
                        }
                    }
                });
            }
        } catch (excepcion) {
            toast.current?.show({ severity: 'error', summary: MENSAJE_ACTUALIZACION_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setCambiandoEstado(false);
        }
    };

    /**
     * Activar va por confirmación simple; **desactivar abre el diálogo del motivo**.
     *
     * `confirmDialog` no sirve para pedir un texto obligatorio —no valida ni marca el campo—, así que la
     * baja tiene su propio formulario.
     */
    const confirmarCambioDeEstado = (empleado: Empleado) => {
        if (empleado.activo) {
            setDesactivarDe(empleado);
            setSituacionElegida(SITUACIONES_LABORALES[0].valor);
            setMotivoBaja('');
            setErrorMotivo(null);
            return;
        }

        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_ESTADO_LABORAL}</span>
                    <small className="text-500">{DETALLE_CAMBIO_ESTADO_LABORAL}</small>
                </div>
            ),
            header: 'Activar empleado',
            icon: 'pi pi-question-circle',
            acceptLabel: 'Activar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: () => aplicarCambioDeEstado(empleado, true)
        });
    };

    /** El guardado del diálogo de baja: el motivo es obligatorio y se valida acá también. */
    const guardarDesactivacion = () => {
        if (!desactivarDe) {
            return;
        }

        if (!motivoBaja.trim()) {
            setErrorMotivo(MENSAJE_MOTIVO_REQUERIDO);
            return;
        }

        void aplicarCambioDeEstado(desactivarDe, false, situacionElegida, motivoBaja.trim());
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <div className="flex align-items-center gap-2">
                    <h5 className="m-0">Empleados</h5>
                    {/*
                      * Criterio 4 del #75, con el molde del #37 y el #52: **se dice** que la pantalla
                      * está en modo lectura, en vez de dejar al usuario buscando botones que no están.
                      */}
                    {!puedeRegistrar && !puedeModificar && <Tag value={ETIQUETA_SOLO_LECTURA} severity="info" />}
                </div>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    {/* Criterio 3: el desplegable se arma con el catálogo real de puestos. */}
                    <Dropdown
                        value={puestoFiltrado}
                        options={puestos.map((puesto) => puesto.nombre)}
                        onChange={(evento) => setPuestoFiltrado(evento.value ?? null)}
                        placeholder="Todo puesto"
                        showClear
                        filter
                    />
                    {/* El atajo que el criterio 3 realmente busca: «ver los mecánicos disponibles». */}
                    <Button
                        label={ETIQUETA_SOLO_MECANICOS}
                        icon="pi pi-wrench"
                        outlined={!soloMecanicos}
                        onClick={() => setSoloMecanicos((previo) => !previo)}
                        tooltip={AVISO_SOLO_MECANICOS}
                        tooltipOptions={{ position: 'bottom', style: { maxWidth: '20rem' } }}
                    />
                    {puedeRegistrar && <Button label="Nuevo empleado" icon="pi pi-plus" onClick={() => setDialogoVisible(true)} />}
                </div>
            </div>
            <span className="text-500 text-sm">
                {visibles.length} {visibles.length === 1 ? 'empleado' : 'empleados'}
                {visibles.length !== empleados.length ? ` de ${empleados.length}` : ''}
            </span>
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />
                    <ConfirmDialog />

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
                        value={visibles}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['identificacion', 'nombre', 'puesto', 'correo', 'nombreUsuario']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        sortField="nombre"
                        sortOrder={1}
                    >
                        <Column field="identificacion" header="Identificación" sortable />
                        <Column field="nombre" header="Nombre" sortable />
                        <Column field="puesto" header="Puesto" body={(fila: Empleado) => fila.puesto ?? '—'} sortable />
                        <Column field="telefono" header="Teléfono" body={(fila: Empleado) => fila.telefono ?? '—'} />
                        <Column field="correo" header="Correo" body={(fila: Empleado) => fila.correo ?? '—'} />
                        <Column header="Contratación" body={(fila: Empleado) => enFecha(fila.fechaContratacion)} />
                        {/* El usuario vinculado: no es columna de `Empleados`, la API lo resuelve. */}
                        <Column header="Usuario" body={(fila: Empleado) => fila.nombreUsuario ?? '—'} />
                        <Column
                            header="Estado laboral"
                            body={(fila: Empleado) => <Tag value={fila.activo ? ESTADO_LABORAL.activo : ESTADO_LABORAL.inactivo} severity={fila.activo ? 'success' : 'danger'} />}
                        />
                        {/* #74: editar y estado laboral, cada uno con su permiso y su camino. */}
                        <Column
                            header="Acciones"
                            headerStyle={{ width: '12rem' }}
                            body={(fila: Empleado) => (
                                <div className="flex gap-1">
                                    {puedeModificar && <Button icon="pi pi-pencil" text size="small" onClick={() => abrirEdicion(fila)} tooltip="Editar" />}
                                    {puedeCambiarEstado && (
                                        <Button
                                            icon={fila.activo ? 'pi pi-user-minus' : 'pi pi-user-plus'}
                                            text
                                            size="small"
                                            severity={fila.activo ? 'danger' : 'success'}
                                            loading={cambiandoEstado}
                                            onClick={() => confirmarCambioDeEstado(fila)}
                                            tooltip={fila.activo ? 'Desactivar' : 'Activar'}
                                        />
                                    )}
                                </div>
                            )}
                        />
                    </DataTable>
                </div>
            </div>

            {/* --- El alta (criterios 1 a 5) --- */}
            <Dialog
                header={editando ? `Editar ${editando.nombre}` : 'Nuevo empleado'}
                visible={dialogoVisible}
                style={{ width: '45rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrarDialogo}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarDialogo} disabled={guardando} />
                        <Button label={editando ? 'Guardar cambios' : 'Crear empleado'} icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label htmlFor="identificacion">Identificación *</label>
                        {/* `maxLength` = el largo real de la columna, no un número redondo. */}
                        <InputText
                            id="identificacion"
                            value={identificacion}
                            onChange={(evento) => setIdentificacion(evento.target.value)}
                            maxLength={LARGOS_DE_EMPLEADO.identificacion}
                            className="w-full"
                        />
                        {errores.identificacion && <small className="p-error block mt-1">{errores.identificacion}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="nombre">Nombre completo *</label>
                        <InputText id="nombre" value={nombre} onChange={(evento) => setNombre(evento.target.value)} maxLength={LARGOS_DE_EMPLEADO.nombre} className="w-full" />
                        {errores.nombre && <small className="p-error block mt-1">{errores.nombre}</small>}
                    </div>

                    <div className="col-12">
                        {/* §2.d: se dice **por qué** los dos campos son libres y qué consecuencia tiene. */}
                        <Message severity="info" className="w-full" text={AVISO_PUESTO_CATALOGO} />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="puesto">Puesto *</label>
                        {/*
                          * Catálogo cerrado (`PuestosEmpleados`), no un desplegable de sugerencias:
                          * de acá sale también «quién es mecánico» en toda la aplicación (§2.d).
                          */}
                        <Dropdown
                            inputId="puesto"
                            value={puestoEmpleadoId}
                            options={puestos.map((puesto) => ({ label: puesto.nombre, value: puesto.id }))}
                            onChange={(evento) => setPuestoEmpleadoId(evento.value ?? null)}
                            placeholder="Puesto"
                            className="w-full"
                        />
                        {errores.puesto && <small className="p-error block mt-1">{errores.puesto}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="tipoIdentificacion">Tipo de identificación *</label>
                        <Dropdown
                            inputId="tipoIdentificacion"
                            value={tipoIdentificacionId}
                            options={tiposIdentificacion.map((tipo) => ({ label: tipo.nombre, value: tipo.id }))}
                            onChange={(evento) => setTipoIdentificacionId(evento.value ?? null)}
                            placeholder="Tipo de identificación"
                            className="w-full"
                        />
                        {errores.tipoIdentificacion && <small className="p-error block mt-1">{errores.tipoIdentificacion}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="telefono">Teléfono</label>
                        <InputText id="telefono" value={telefono} onChange={(evento) => setTelefono(evento.target.value)} maxLength={LARGOS_DE_EMPLEADO.telefono} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="correo">Correo</label>
                        <InputText id="correo" value={correo} onChange={(evento) => setCorreo(evento.target.value)} maxLength={LARGOS_DE_EMPLEADO.correo} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contratacion">Fecha de contratación *</label>
                        <Calendar
                            inputId="contratacion"
                            value={fechaContratacion}
                            onChange={(evento) => setFechaContratacion((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            maxDate={new Date()}
                            showIcon
                            className={`w-full ${errores.fechaContratacion ? 'p-invalid' : ''}`}
                        />
                        {errores.fechaContratacion && <small className="p-error">{errores.fechaContratacion}</small>}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="direccion">Dirección</label>
                        <InputTextarea
                            id="direccion"
                            value={direccion}
                            onChange={(evento) => setDireccion(evento.target.value)}
                            rows={2}
                            maxLength={LARGOS_DE_EMPLEADO.direccion}
                            className="w-full"
                            autoResize
                        />
                    </div>

                    <div className="col-12">
                        {/*
                          * §2.a del #74: **el estado laboral no está en este formulario** —tiene su
                          * propio botón— y sólo tiene dos valores. Se dice que «Suspendido» falta en la
                          * base en vez de ofrecerlo y guardarlo como «Inactivo».
                          */}
                        <Message severity="info" className="w-full" text={AVISO_SUSPENDIDO_PENDIENTE} />
                    </div>

                    <div className="col-12">
                        {/*
                          * Criterio 1, «usuario asociado cuando corresponda»: **hoy no corresponde
                          * nunca.** `Usuarios.EmpleadoID` es `NOT NULL`, así que no hay usuarios libres
                          * y cualquier vínculo desde acá se rechazaría. Se dice en vez de ofrecer un
                          * desplegable que siempre falla.
                          */}
                        <Message severity="warn" className="w-full" text={AVISO_VINCULO_NO_DISPONIBLE} />
                    </div>
                </div>
            </Dialog>

            {/* --- La baja del empleado: situación y motivo (#74, decisión de la ronda de dudas) --- */}
            <Dialog
                header={`Desactivar a ${desactivarDe?.nombre ?? ''}`}
                visible={Boolean(desactivarDe)}
                style={{ width: '32rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setDesactivarDe(null)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setDesactivarDe(null)} disabled={cambiandoEstado} />
                        <Button label="Desactivar" icon="pi pi-check" severity="danger" onClick={guardarDesactivacion} loading={cambiandoEstado} />
                    </div>
                }
            >
                <div className="flex flex-column gap-3">
                    <span className="text-500">{DETALLE_CAMBIO_ESTADO_LABORAL}</span>

                    <div className="field">
                        <label htmlFor="situacion">Situación *</label>
                        <Dropdown
                            inputId="situacion"
                            value={situacionElegida}
                            options={SITUACIONES_LABORALES}
                            optionLabel="etiqueta"
                            optionValue="valor"
                            onChange={(evento) => setSituacionElegida(evento.value)}
                            className="w-full"
                        />
                        {/* La columna es un `bit`: las dos se guardan igual y la diferencia vive en la bitácora. */}
                        <small className="text-500 block mt-1">{AVISO_SITUACION_EN_BITACORA}</small>
                    </div>

                    <div className="field">
                        <label htmlFor="motivoBaja">Motivo *</label>
                        {/* `maxLength` = el largo real que la bitácora guarda, no un número redondo. */}
                        <InputTextarea
                            id="motivoBaja"
                            value={motivoBaja}
                            onChange={(evento) => {
                                setMotivoBaja(evento.target.value);
                                setErrorMotivo(null);
                            }}
                            rows={3}
                            maxLength={300}
                            className="w-full"
                            autoResize
                        />
                        {errorMotivo && <small className="p-error block mt-1">{errorMotivo}</small>}
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default EmpleadosPage;
