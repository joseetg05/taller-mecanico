'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { FilterMatchMode } from 'primereact/api';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Empleado, SugerenciasDeEmpleado } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_PUESTO_TEXTO_LIBRE,
    AVISO_VINCULO_NO_DISPONIBLE,
    ESTADO_LABORAL,
    LARGOS_DE_EMPLEADO,
    MENSAJE_ALTA_EXITOSA,
    MENSAJE_ALTA_FALLIDA,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_EMPLEADOS
} from '../../../data/empleados';
import { ErrorDeNegocio, ErrorHttp, empleadosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const enFecha = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleDateString('es-CR') : '—');

/**
 * Empleados (#73).
 *
 * El módulo existía **a medias**: cuatro filas en la tabla —tres mecánicos que el #49 sembró para poder
 * probar las citas—, un `GET` que leía por repositorio y **ninguna clave de permiso propia**. Esta
 * pantalla lo estrena de verdad.
 *
 * Dos cosas que conviene saber antes de tocarla:
 *
 * - **`Puesto` y `Especialidad` son texto libre**, y de la segunda sale «quién es mecánico» en toda la
 *   aplicación. Por eso el formulario **sugiere** los valores ya usados en vez de imponer un catálogo.
 * - **El «usuario asociado» del criterio 1 no se puede vincular desde acá hoy**: `Usuarios.EmpleadoID`
 *   es `NOT NULL`, así que no existe ningún usuario libre. El aviso lo dice en vez de ofrecer un
 *   desplegable que siempre falla.
 */
const EmpleadosPage = () => {
    const [empleados, setEmpleados] = useState<Empleado[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);
    const [sugerencias, setSugerencias] = useState<SugerenciasDeEmpleado>({ puestos: [], especialidades: [] });

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [identificacion, setIdentificacion] = useState('');
    const [nombre, setNombre] = useState('');
    const [puesto, setPuesto] = useState<string | null>(null);
    const [especialidad, setEspecialidad] = useState<string | null>(null);
    const [telefono, setTelefono] = useState('');
    const [correo, setCorreo] = useState('');
    const [direccion, setDireccion] = useState('');
    const [fechaContratacion, setFechaContratacion] = useState<Date | null>(null);
    const [errores, setErrores] = useState<{ identificacion?: string; nombre?: string; puesto?: string }>({});
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('empleados');
    const puedeRegistrar = permisos.tiene('empleados/registrar');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setEmpleados(await empleadosService.listar());
            setErrorDeCarga(null);
        } catch (excepcion) {
            setEmpleados([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /**
     * Las sugerencias de puesto y especialidad (§2.d).
     *
     * Se piden al abrir el diálogo y no al cargar la pantalla: cambian cada vez que se agrega un
     * empleado, así que pedirlas una sola vez al inicio las dejaría viejas.
     */
    useEffect(() => {
        if (!dialogoVisible) {
            return;
        }

        let vivo = true;

        const traer = async () => {
            try {
                const datos = await empleadosService.listarSugerencias();

                if (vivo) {
                    setSugerencias(datos);
                }
            } catch {
                /* Son sugerencias: sin ellas el campo sigue aceptando texto libre. */
                if (vivo) {
                    setSugerencias({ puestos: [], especialidades: [] });
                }
            }
        };

        void traer();

        return () => {
            vivo = false;
        };
    }, [dialogoVisible]);

    /*
     * §11.1 de la guía: la búsqueda de un `DataTable` va con la prop `filters` y una entrada `global`,
     * envuelta en `useMemo`. Con `globalFilter` a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_EMPLEADOS;

    const cerrarDialogo = () => {
        setDialogoVisible(false);
        setIdentificacion('');
        setNombre('');
        setPuesto(null);
        setEspecialidad(null);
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

        /* `Puesto` es nullable en la tabla y obligatorio por criterio (§2.b). */
        if (!puesto?.trim()) {
            nuevos.puesto = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        setErrores(nuevos);

        if (Object.keys(nuevos).length > 0) {
            return;
        }

        setGuardando(true);

        try {
            const creado = await empleadosService.crear({
                identificacion: identificacion.trim(),
                nombre: nombre.trim(),
                puesto: (puesto ?? '').trim(),
                especialidad: especialidad?.trim() || undefined,
                telefono: telefono.trim() || undefined,
                correo: correo.trim() || undefined,
                direccion: direccion.trim() || undefined,
                /* Sólo la fecha: la columna es `date`, no `datetime2`. */
                fechaContratacion: fechaContratacion ? fechaContratacion.toISOString().slice(0, 10) : undefined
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

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Empleados</h5>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    {puedeRegistrar && <Button label="Nuevo empleado" icon="pi pi-plus" onClick={() => setDialogoVisible(true)} />}
                </div>
            </div>
            <span className="text-500 text-sm">
                {empleados.length} {empleados.length === 1 ? 'empleado' : 'empleados'}
            </span>
        </div>
    );

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <Toast ref={toast} />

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
                        value={empleados}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['identificacion', 'nombre', 'puesto', 'especialidad', 'correo', 'nombreUsuario']}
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
                        <Column field="especialidad" header="Especialidad" body={(fila: Empleado) => fila.especialidad ?? '—'} />
                        <Column field="telefono" header="Teléfono" body={(fila: Empleado) => fila.telefono ?? '—'} />
                        <Column field="correo" header="Correo" body={(fila: Empleado) => fila.correo ?? '—'} />
                        <Column header="Contratación" body={(fila: Empleado) => enFecha(fila.fechaContratacion)} />
                        {/* El usuario vinculado: no es columna de `Empleados`, la API lo resuelve. */}
                        <Column header="Usuario" body={(fila: Empleado) => fila.nombreUsuario ?? '—'} />
                        <Column
                            header="Estado laboral"
                            body={(fila: Empleado) => <Tag value={fila.activo ? ESTADO_LABORAL.activo : ESTADO_LABORAL.inactivo} severity={fila.activo ? 'success' : 'danger'} />}
                        />
                    </DataTable>
                </div>
            </div>

            {/* --- El alta (criterios 1 a 5) --- */}
            <Dialog
                header="Nuevo empleado"
                visible={dialogoVisible}
                style={{ width: '45rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrarDialogo}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrarDialogo} disabled={guardando} />
                        <Button label="Crear empleado" icon="pi pi-check" onClick={guardar} loading={guardando} />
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
                        <Message severity="info" className="w-full" text={AVISO_PUESTO_TEXTO_LIBRE} />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="puesto">Puesto *</label>
                        {/*
                          * `editable`: es un desplegable **de sugerencias**, no un catálogo. Cerrarlo
                          * impediría el primer puesto nuevo, y abrirlo sin sugerencias deja que
                          * convivan tres formas de escribir «Mecánico».
                          */}
                        <Dropdown
                            inputId="puesto"
                            value={puesto}
                            options={sugerencias.puestos}
                            onChange={(evento) => setPuesto(evento.value ?? null)}
                            editable
                            placeholder="Puesto"
                            className="w-full"
                        />
                        {errores.puesto && <small className="p-error block mt-1">{errores.puesto}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="especialidad">Especialidad</label>
                        {/* De este campo sale «quién es mecánico» en toda la aplicación (§2.d). */}
                        <Dropdown
                            inputId="especialidad"
                            value={especialidad}
                            options={sugerencias.especialidades}
                            onChange={(evento) => setEspecialidad(evento.value ?? null)}
                            editable
                            showClear
                            placeholder="Especialidad"
                            className="w-full"
                        />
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
                        <label htmlFor="contratacion">Fecha de contratación</label>
                        <Calendar
                            inputId="contratacion"
                            value={fechaContratacion}
                            onChange={(evento) => setFechaContratacion((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            showIcon
                            className="w-full"
                        />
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
                          * Criterio 1, «usuario asociado cuando corresponda»: **hoy no corresponde
                          * nunca.** `Usuarios.EmpleadoID` es `NOT NULL`, así que no hay usuarios libres
                          * y cualquier vínculo desde acá se rechazaría. Se dice en vez de ofrecer un
                          * desplegable que siempre falla.
                          */}
                        <Message severity="warn" className="w-full" text={AVISO_VINCULO_NO_DISPONIBLE} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default EmpleadosPage;
