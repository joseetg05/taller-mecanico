'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { FilterMatchMode } from 'primereact/api';
import { InputNumber } from 'primereact/inputnumber';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Servicio } from '@/types';
import { enColones } from '../../../data/clientes';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import {
    AVISO_CAMBIO_EN_BITACORA,
    AVISO_DOCUMENTOS_CONSERVAN_PRECIO,
    CONFIRMAR_CAMBIO_DE_PRECIO,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_PRECIO_ACTUALIZADO,
    MENSAJE_PRECIO_FALLIDO,
    MENSAJE_PRECIO_INVALIDO,
    MENSAJE_SIN_COINCIDENCIAS,
    MENSAJE_SIN_SERVICIOS,
    detalleDelCambio
} from '../../../data/servicios';
import { ErrorDeNegocio, ErrorHttp, serviciosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/**
 * Catálogo de servicios (#79).
 *
 * Lo único que esta pantalla hace es **cambiar una tarifa**, y por eso muestra tres cosas que un
 * catálogo normal no mostraría:
 *
 * - **en cuántos documentos se usa el servicio**, porque es lo que el criterio 4 protege;
 * - **que esos documentos no se van a mover**, que es la pregunta que cualquiera se hace antes de
 *   tocar un precio;
 * - **que el cambio queda registrado**, porque la bitácora es el único histórico de precios que hay.
 *
 * El alta y la edición general del servicio son el **#78**.
 */
const ServiciosPage = () => {
    const [servicios, setServicios] = useState<Servicio[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [editando, setEditando] = useState<Servicio | null>(null);
    const [precioNuevo, setPrecioNuevo] = useState<number | null>(null);
    const [errorDePrecio, setErrorDePrecio] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('servicios');
    /*
     * Criterio 1: la acción **no se muestra** sin la clave. Esconder el botón es comodidad —la API
     * responde 403 igual—, pero ofrecer una acción que va a rebotar es peor que no ofrecerla.
     */
    const puedeModificarPrecio = permisos.tiene('servicios/modificar-precio');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setServicios(await serviciosService.listar());
            setErrorDeCarga(null);
        } catch (excepcion) {
            setServicios([]);
            setErrorDeCarga(detalleDelFallo(excepcion, MENSAJE_CARGA_FALLIDA));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    /*
     * §11.1 de la guía: la búsqueda va con `filters` + entrada `global` en `useMemo`. Con `globalFilter`
     * a secas la grilla se vacía y revienta con `TypeError`.
     */
    const filtros = useMemo<DataTableFilterMeta>(() => ({ global: { value: filtro, matchMode: FilterMatchMode.CONTAINS } }), [filtro]);

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_SERVICIOS;

    const abrirPrecio = (servicio: Servicio) => {
        setEditando(servicio);
        setPrecioNuevo(servicio.precioBase);
        setErrorDePrecio(null);
    };

    /** Criterios 2, 3 y 5. */
    const guardarPrecio = () => {
        if (!editando) {
            return;
        }

        /* Criterio 5, antes de llamar: el literal es el mismo que devuelve el procedimiento. */
        if (precioNuevo === null || precioNuevo <= 0) {
            setErrorDePrecio(MENSAJE_PRECIO_INVALIDO);
            return;
        }

        if (precioNuevo === editando.precioBase) {
            setEditando(null);
            return;
        }

        confirmDialog({
            /* Criterio 2: la confirmación **muestra el anterior y el nuevo**. */
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_DE_PRECIO}</span>
                    <span className="font-medium">{detalleDelCambio(enColones(editando.precioBase), enColones(precioNuevo))}</span>
                    <small className="text-500">{AVISO_DOCUMENTOS_CONSERVAN_PRECIO}</small>
                </div>
            ),
            header: `Precio de ${editando.nombre}`,
            icon: 'pi pi-dollar',
            acceptLabel: 'Aplicar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho y este mensaje es largo. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setGuardando(true);

                try {
                    const actualizado = await serviciosService.actualizarPrecio(editando.id, precioNuevo);
                    setServicios((previos) => previos.map((item) => (item.id === actualizado.id ? actualizado : item)));
                    setEditando(null);
                    toast.current?.show({ severity: 'success', summary: MENSAJE_PRECIO_ACTUALIZADO, detail: actualizado.nombre, life: 4000 });
                } catch (excepcion) {
                    /* El diálogo no se cierra: el valor escrito se conserva para corregirlo. */
                    toast.current?.show({ severity: 'error', summary: MENSAJE_PRECIO_FALLIDO, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
                } finally {
                    setGuardando(false);
                }
            }
        });
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Servicios</h5>
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                </span>
            </div>
            {/* Criterio 4, dicho antes de que alguien pregunte. */}
            <span className="text-500 text-sm">{AVISO_DOCUMENTOS_CONSERVAN_PRECIO}</span>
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
                        value={servicios}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['codigoInterno', 'nombre', 'categoria']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        sortField="nombre"
                        sortOrder={1}
                    >
                        <Column field="codigoInterno" header="Código" sortable />
                        <Column field="nombre" header="Servicio" sortable />
                        <Column field="categoria" header="Categoría" body={(fila: Servicio) => fila.categoria ?? '—'} sortable />
                        <Column field="precioBase" header="Precio base" body={(fila: Servicio) => enColones(fila.precioBase)} sortable />
                        <Column header="Impuesto" body={(fila: Servicio) => (fila.porcentajeImpuesto === null ? '—' : `${fila.porcentajeImpuesto}%`)} />
                        {/*
                          * Lo que el criterio 4 protege, a la vista: cambiar el precio no toca estos
                          * documentos, y verlos hace que el número deje de dar miedo.
                          */}
                        <Column
                            header="En documentos"
                            body={(fila: Servicio) => (
                                <div className="flex flex-wrap gap-1">
                                    <Tag value={`${fila.usosEnOrdenes} órdenes`} severity={fila.usosEnOrdenes > 0 ? 'info' : undefined} />
                                    <Tag value={`${fila.usosEnCotizaciones} cotizaciones`} severity={fila.usosEnCotizaciones > 0 ? 'info' : undefined} />
                                </div>
                            )}
                        />
                        <Column header="Estado" body={(fila: Servicio) => <Tag value={fila.activo ? 'Activo' : 'Inactivo'} severity={fila.activo ? 'success' : 'danger'} />} />
                        <Column
                            header="Acciones"
                            headerStyle={{ width: '10rem' }}
                            body={(fila: Servicio) => (puedeModificarPrecio ? <Button label="Precio" icon="pi pi-dollar" size="small" outlined onClick={() => abrirPrecio(fila)} /> : null)}
                        />
                    </DataTable>
                </div>
            </div>

            {/* --- El cambio de precio (criterios 2, 3 y 5) --- */}
            <Dialog
                header={editando ? `Precio de ${editando.nombre}` : 'Precio'}
                visible={Boolean(editando)}
                style={{ width: '32rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={() => setEditando(null)}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setEditando(null)} disabled={guardando} />
                        <Button label="Continuar" icon="pi pi-check" onClick={guardarPrecio} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12 md:col-6">
                        <label>Precio actual</label>
                        <InputText value={enColones(editando?.precioBase ?? null)} readOnly className="w-full" />
                    </div>

                    <div className="field col-12 md:col-6">
                        <label htmlFor="precioNuevo">Precio nuevo *</label>
                        {/*
                          * §11.1 de la guía: **`InputNumber` confirma al perder el foco.** Con
                          * `onValueChange` el estado sigue al valor, así que aplicar el cambio con el
                          * campo enfocado manda lo que el usuario ve y no el precio anterior — el
                          * defecto que apareció tres veces en el bloque anterior.
                          */}
                        <InputNumber
                            inputId="precioNuevo"
                            value={precioNuevo}
                            onValueChange={(evento) => setPrecioNuevo(evento.value ?? null)}
                            min={0}
                            mode="currency"
                            currency="CRC"
                            locale="es-CR"
                            className="w-full"
                        />
                        {errorDePrecio && <small className="p-error block mt-1">{errorDePrecio}</small>}
                    </div>

                    <div className="col-12">
                        {/* §2.b: la bitácora es el histórico. Se dice dónde queda el cambio. */}
                        <Message severity="info" className="w-full" text={AVISO_CAMBIO_EN_BITACORA} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default ServiciosPage;
