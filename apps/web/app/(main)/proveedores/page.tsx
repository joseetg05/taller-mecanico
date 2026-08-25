'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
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
import { Proveedor, ProveedorNuevo, TipoIdentificacion } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    ANCHO_CONFIRMACION,
    AVISO_SIN_BORRADO,
    CONFIRMAR_ACTIVAR,
    CONFIRMAR_DESACTIVAR,
    LARGO_CONDICIONES_PAGO,
    LARGO_CONTACTO_CARGO,
    LARGO_CONTACTO_NOMBRE,
    LARGO_CORREO,
    LARGO_DIRECCION,
    LARGO_IDENTIFICACION,
    LARGO_RAZON_SOCIAL,
    LARGO_TELEFONO,
    MENSAJE_CAMPOS_OBLIGATORIOS,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_ESTADO_ACTUALIZADO,
    MENSAJE_ESTADO_FALLIDO,
    MENSAJE_GUARDADO_FALLIDO,
    MENSAJE_IDENTIFICACION_REPETIDA,
    MENSAJE_PROVEEDOR_ACTUALIZADO,
    MENSAJE_PROVEEDOR_REGISTRADO,
    MENSAJE_SIN_PROVEEDORES,
    MENSAJE_SIN_PROVEEDORES_FILTRADOS,
    TITULO_PROVEEDORES
} from '../../../data/proveedores';
import { useRouter } from 'next/navigation';
import { ErrorDeNegocio, ErrorHttp, proveedoresService, tiposIdentificacionesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

const FORMULARIO_VACIO: Omit<ProveedorNuevo, 'tipoIdentificacionId'> = {
    identificacion: '',
    razonSocial: '',
    telefono: '',
    correo: '',
    direccion: '',
    condicionesPago: '',
    contactoNombre: '',
    contactoCargo: '',
    contactoTelefono: '',
    contactoCorreo: ''
};

/**
 * Catálogo de proveedores (#94).
 *
 * Abre el módulo de compras: sin proveedores no hay compra que registrar (#97), ni productos
 * suministrados (#95), ni saldos (#96).
 *
 * **No hay botón de eliminar**, y la pantalla lo dice en vez de esconderlo: el criterio 6 no nombra un
 * `_Eliminar` y borrar un proveedor con compras rompería la trazabilidad. Es la decisión del #86.
 */
const ProveedoresPage = () => {
    const toast = useRef<Toast>(null);
    const router = useRouter();
    const permisos = usePermisos('proveedores');

    const [proveedores, setProveedores] = useState<Proveedor[]>([]);
    const [cargando, setCargando] = useState(true);
    const [busqueda, setBusqueda] = useState('');

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<Proveedor | null>(null);
    const [formulario, setFormulario] = useState<Omit<ProveedorNuevo, 'tipoIdentificacionId'>>(FORMULARIO_VACIO);
    const [tipoIdentificacionId, setTipoIdentificacionId] = useState<number | null>(null);
    const [tiposIdentificacion, setTiposIdentificacion] = useState<TipoIdentificacion[]>([]);
    const [errores, setErrores] = useState<Record<string, string>>({});
    const [guardando, setGuardando] = useState(false);

    const puedeRegistrar = permisos.tiene('proveedores/registrar');
    const puedeModificar = permisos.tiene('proveedores/modificar');
    const puedeDesactivar = permisos.tiene('proveedores/desactivar');

    /* §11.1: `filters` con una entrada `global`, envuelta en `useMemo`. Con `globalFilter` a secas la grilla revienta. */
    const filtros = useMemo<DataTableFilterMeta>(
        () => ({ global: { value: busqueda, matchMode: FilterMatchMode.CONTAINS } }),
        [busqueda]
    );

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setProveedores(await proveedoresService.listar());
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_CARGA_FALLIDA, life: 5000 });
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /* Mismo patrón que el catálogo de puestos de Empleados, para `tipoIdentificacionId` (#198). */
    useEffect(() => {
        (async () => {
            try {
                setTiposIdentificacion(await tiposIdentificacionesService.listar());
            } catch {
                /* Sin el catálogo el dropdown queda vacío; el guardado sigue validando igual. */
            }
        })();
    }, []);

    const abrir = (proveedor: Proveedor | null) => {
        setEditando(proveedor);
        setErrores({});
        setTipoIdentificacionId(proveedor ? proveedor.tipoIdentificacionId : null);
        setFormulario(
            proveedor
                ? {
                      identificacion: proveedor.identificacion,
                      razonSocial: proveedor.razonSocial,
                      telefono: proveedor.telefono ?? '',
                      correo: proveedor.correo ?? '',
                      direccion: proveedor.direccion ?? '',
                      condicionesPago: proveedor.condicionesPago ?? '',
                      contactoNombre: proveedor.contactoPrincipal ?? '',
                      contactoCargo: proveedor.contactoPrincipalCargo ?? '',
                      contactoTelefono: proveedor.contactoPrincipalTelefono ?? '',
                      contactoCorreo: proveedor.contactoPrincipalCorreo ?? ''
                  }
                : FORMULARIO_VACIO
        );
        setDialogoVisible(true);
    };

    const campo = (clave: keyof Omit<ProveedorNuevo, 'tipoIdentificacionId'>, valor: string) => {
        setFormulario((previo) => ({ ...previo, [clave]: valor }));
        setErrores((previos) => {
            const { [clave]: _descartado, ...resto } = previos;

            return resto;
        });
    };

    const guardar = async () => {
        const nuevos: Record<string, string> = {};

        /* Criterio 2, con el literal exacto. La API valida igual: esto es para no ir y volver. */
        if (!formulario.identificacion.trim()) {
            nuevos.identificacion = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (!formulario.razonSocial.trim()) {
            nuevos.razonSocial = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        /* `TipoIdentificacionID` es FK obligatoria desde el #198. */
        if (!tipoIdentificacionId) {
            nuevos.tipoIdentificacion = MENSAJE_CAMPOS_OBLIGATORIOS;
        }

        if (Object.keys(nuevos).length > 0) {
            setErrores(nuevos);
            return;
        }

        /*
         * Criterio 3, **antes** de mandar el formulario entero. El procedimiento vuelve a validarlo
         * —es el que manda— pero avisar acá evita que el usuario pierda lo que escribió.
         */
        try {
            const { disponible } = await proveedoresService.validarIdentificacion(formulario.identificacion.trim(), editando?.id);

            if (!disponible) {
                setErrores({ identificacion: MENSAJE_IDENTIFICACION_REPETIDA });
                return;
            }
        } catch {
            /* Si la comprobación previa falla, se sigue: la validación de verdad es la del procedimiento. */
        }

        setGuardando(true);

        const datos: ProveedorNuevo = { ...formulario, tipoIdentificacionId: tipoIdentificacionId as number };

        try {
            if (editando) {
                await proveedoresService.actualizar(editando.id, datos);
                toast.current?.show({ severity: 'success', summary: MENSAJE_PROVEEDOR_ACTUALIZADO, life: 4000 });
            } else {
                await proveedoresService.crear(datos);
                toast.current?.show({ severity: 'success', summary: MENSAJE_PROVEEDOR_REGISTRADO, life: 4000 });
            }

            setDialogoVisible(false);
            await cargar();
        } catch (excepcion) {
            const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            /* El diálogo **no se cierra**: el usuario corrige sin volver a llenar todo. */
            if (detalle === MENSAJE_IDENTIFICACION_REPETIDA) {
                setErrores({ identificacion: detalle });
            }

            toast.current?.show({ severity: 'error', summary: MENSAJE_GUARDADO_FALLIDO, detail: detalle, life: 8000 });
        } finally {
            setGuardando(false);
        }
    };

    const cambiarEstado = (proveedor: Proveedor) => {
        confirmDialog({
            message: proveedor.activo ? CONFIRMAR_DESACTIVAR : CONFIRMAR_ACTIVAR,
            header: proveedor.razonSocial,
            icon: 'pi pi-exclamation-triangle',
            /* §11.4: `confirmDialog` no tiene tope de ancho y se estira de borde a borde. */
            style: ANCHO_CONFIRMACION,
            acceptLabel: proveedor.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            accept: async () => {
                try {
                    await proveedoresService.cambiarEstado(proveedor.id, !proveedor.activo);
                    toast.current?.show({ severity: 'success', summary: MENSAJE_ESTADO_ACTUALIZADO, life: 4000 });
                    await cargar();
                } catch (excepcion) {
                    toast.current?.show({
                        severity: 'error',
                        summary: MENSAJE_ESTADO_FALLIDO,
                        detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                        life: 8000
                    });
                }
            }
        });
    };

    const cabecera = (
        <div className="flex flex-wrap align-items-center justify-content-between gap-2">
            <h5 className="m-0">{TITULO_PROVEEDORES}</h5>
            <div className="flex gap-2">
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={busqueda} onChange={(evento) => setBusqueda(evento.target.value)} placeholder="Buscar proveedor" />
                </span>
                {puedeRegistrar && <Button label="Nuevo proveedor" icon="pi pi-plus" onClick={() => abrir(null)} />}
            </div>
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />
            <ConfirmDialog />
            <div className="col-12">
                <div className="card">
                    <DataTable
                        value={proveedores}
                        loading={cargando}
                        dataKey="id"
                        header={cabecera}
                        filters={filtros}
                        globalFilterFields={['razonSocial', 'identificacion', 'correo', 'contactoPrincipal']}
                        emptyMessage={busqueda ? MENSAJE_SIN_PROVEEDORES_FILTRADOS : MENSAJE_SIN_PROVEEDORES}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        responsiveLayout="scroll"
                    >
                        <Column field="identificacion" header="Identificación" sortable style={{ minWidth: '10rem' }} />
                        <Column field="razonSocial" header="Razón social" sortable style={{ minWidth: '14rem' }} />
                        <Column field="telefono" header="Teléfono" body={(fila: Proveedor) => fila.telefono ?? '—'} style={{ minWidth: '9rem' }} />
                        <Column field="correo" header="Correo" body={(fila: Proveedor) => fila.correo ?? '—'} style={{ minWidth: '13rem' }} />
                        <Column
                            field="contactoPrincipal"
                            header="Contacto principal"
                            style={{ minWidth: '13rem' }}
                            body={(fila: Proveedor) =>
                                fila.contactoPrincipal ? (
                                    <span>
                                        {fila.contactoPrincipal}
                                        {fila.contactoPrincipalCargo && <span className="block text-500 text-sm">{fila.contactoPrincipalCargo}</span>}
                                    </span>
                                ) : (
                                    <span className="text-500">—</span>
                                )
                            }
                        />
                        <Column field="condicionesPago" header="Condiciones de pago" body={(fila: Proveedor) => fila.condicionesPago ?? '—'} style={{ minWidth: '11rem' }} />
                        <Column
                            field="activo"
                            header="Estado"
                            sortable
                            style={{ minWidth: '8rem' }}
                            body={(fila: Proveedor) => <Tag severity={fila.activo ? 'success' : 'danger'} value={fila.activo ? 'Activo' : 'Inactivo'} />}
                        />
                        <Column
                            header="Acciones"
                            style={{ minWidth: '10rem' }}
                            body={(fila: Proveedor) => (
                                <div className="flex gap-2">
                                    {/* #95: productos suministrados y contactos. */}
                                    <Button icon="pi pi-list" rounded outlined severity="secondary" onClick={() => router.push(`/proveedores/${fila.id}`)} tooltip="Detalle" />
                                    {puedeModificar && <Button icon="pi pi-pencil" rounded outlined onClick={() => abrir(fila)} tooltip="Editar" />}
                                    {puedeDesactivar && (
                                        <Button
                                            icon={fila.activo ? 'pi pi-ban' : 'pi pi-check'}
                                            rounded
                                            outlined
                                            severity={fila.activo ? 'danger' : 'success'}
                                            onClick={() => cambiarEstado(fila)}
                                            tooltip={fila.activo ? 'Desactivar' : 'Activar'}
                                        />
                                    )}
                                </div>
                            )}
                        />
                    </DataTable>

                    {/* El criterio 5 habla de eliminar y no hay borrado: se explica en vez de esconderlo. */}
                    <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_SIN_BORRADO} />
                </div>
            </div>

            <Dialog
                header={editando ? 'Editar proveedor' : 'Nuevo proveedor'}
                visible={dialogoVisible}
                style={{ width: '42rem' }}
                modal
                onHide={() => setDialogoVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setDialogoVisible(false)} disabled={guardando} />
                        <Button label="Guardar" icon="pi pi-check" onClick={() => void guardar()} loading={guardando} />
                    </>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-4">
                        <label htmlFor="tipoIdentificacion">Tipo de identificación *</label>
                        {/* FK obligatoria contra `TiposIdentificaciones` (#198): ver el mismo patrón en Empleados. */}
                        <Dropdown
                            inputId="tipoIdentificacion"
                            value={tipoIdentificacionId}
                            options={tiposIdentificacion.map((t) => ({ label: t.nombre, value: t.id }))}
                            placeholder="Elegí un tipo"
                            onChange={(evento) => setTipoIdentificacionId(evento.value ?? null)}
                            className={`w-full ${errores.tipoIdentificacion ? 'p-invalid' : ''}`}
                        />
                        {errores.tipoIdentificacion && <small className="p-error block mt-1">{errores.tipoIdentificacion}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="identificacion">
                            Identificación <span className="text-red-500">*</span>
                        </label>
                        <InputText
                            id="identificacion"
                            value={formulario.identificacion}
                            onChange={(evento) => campo('identificacion', evento.target.value)}
                            maxLength={LARGO_IDENTIFICACION}
                            className={`w-full ${errores.identificacion ? 'p-invalid' : ''}`}
                        />
                        {errores.identificacion && <small className="p-error">{errores.identificacion}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="telefono">Teléfono</label>
                        <InputText id="telefono" value={formulario.telefono} onChange={(evento) => campo('telefono', evento.target.value)} maxLength={LARGO_TELEFONO} className="w-full" />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="razonSocial">
                            Nombre o razón social <span className="text-red-500">*</span>
                        </label>
                        <InputText
                            id="razonSocial"
                            value={formulario.razonSocial}
                            onChange={(evento) => campo('razonSocial', evento.target.value)}
                            maxLength={LARGO_RAZON_SOCIAL}
                            className={`w-full ${errores.razonSocial ? 'p-invalid' : ''}`}
                        />
                        {errores.razonSocial && <small className="p-error">{errores.razonSocial}</small>}
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="correo">Correo</label>
                        <InputText id="correo" value={formulario.correo} onChange={(evento) => campo('correo', evento.target.value)} maxLength={LARGO_CORREO} className="w-full" />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="condicionesPago">Condiciones de pago</label>
                        <InputText
                            id="condicionesPago"
                            value={formulario.condicionesPago}
                            onChange={(evento) => campo('condicionesPago', evento.target.value)}
                            maxLength={LARGO_CONDICIONES_PAGO}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="direccion">Dirección</label>
                        <InputTextarea
                            id="direccion"
                            value={formulario.direccion}
                            onChange={(evento) => campo('direccion', evento.target.value)}
                            rows={2}
                            maxLength={LARGO_DIRECCION}
                            className="w-full"
                            autoResize
                        />
                    </div>

                    <div className="col-12">
                        <h6 className="mt-2 mb-2">Contacto principal</h6>
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contactoNombre">Nombre</label>
                        <InputText
                            id="contactoNombre"
                            value={formulario.contactoNombre}
                            onChange={(evento) => campo('contactoNombre', evento.target.value)}
                            maxLength={LARGO_CONTACTO_NOMBRE}
                            className="w-full"
                        />
                        {/* Sin columna `Estado` en la tabla, vaciar el nombre es la única forma de quitarlo. */}
                        <small className="text-500">Dejalo vacío para quitar el contacto.</small>
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contactoCargo">Cargo</label>
                        <InputText
                            id="contactoCargo"
                            value={formulario.contactoCargo}
                            onChange={(evento) => campo('contactoCargo', evento.target.value)}
                            maxLength={LARGO_CONTACTO_CARGO}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contactoTelefono">Teléfono del contacto</label>
                        <InputText
                            id="contactoTelefono"
                            value={formulario.contactoTelefono}
                            onChange={(evento) => campo('contactoTelefono', evento.target.value)}
                            maxLength={LARGO_TELEFONO}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="contactoCorreo">Correo del contacto</label>
                        <InputText
                            id="contactoCorreo"
                            value={formulario.contactoCorreo}
                            onChange={(evento) => campo('contactoCorreo', evento.target.value)}
                            maxLength={LARGO_CORREO}
                            className="w-full"
                        />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default ProveedoresPage;
