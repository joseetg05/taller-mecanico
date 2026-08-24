'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { FilterMatchMode } from 'primereact/api';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { Bodega } from '@/types';
import { MENSAJE_ERROR_INESPERADO } from '../../../../data/errores';
import {
    AVISO_SIN_DESCRIPCION,
    CONFIRMAR_CAMBIO_DE_ESTADO,
    LARGOS_DE_BODEGA,
    MENSAJE_BODEGA_CON_MOVIMIENTOS,
    MENSAJE_BODEGA_FALLIDA,
    MENSAJE_BODEGA_GUARDADA,
    MENSAJE_CARGA_FALLIDA,
    MENSAJE_NOMBRE_REQUERIDO,
    MENSAJE_NO_SE_PUDO_LEER,
    MENSAJE_SIN_BODEGAS,
    MENSAJE_SIN_COINCIDENCIAS,
    avisoDePredeterminada
} from '../../../../data/inventario';
import { ErrorDeNegocio, ErrorHttp, bodegasService } from '../../../../services';
import { usePermisos } from '../../../../hooks/usePermisos';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/**
 * Bodegas (#86).
 *
 * Tres cosas que esta pantalla hace por decisiones del esquema, no por gusto:
 *
 * - **no hay campo de descripción**, porque la columna no existe. Mostrar un campo que no se guarda es
 *   peor que no tenerlo;
 * - **no hay botón de eliminar**. El proyecto no borra catálogos, y borrar una bodega con movimientos
 *   rompería la trazabilidad del #87. Donde estaría el botón, la pantalla explica por qué no está;
 * - **el conteo de productos se muestra al lado del estado**, porque es lo que decide si se puede
 *   desactivar (criterio 3).
 */
const BodegasPage = () => {
    const [bodegas, setBodegas] = useState<Bodega[]>([]);
    const [cargando, setCargando] = useState(true);
    const [filtro, setFiltro] = useState('');
    const [errorDeCarga, setErrorDeCarga] = useState<string | null>(null);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [editando, setEditando] = useState<Bodega | null>(null);
    const [nombre, setNombre] = useState('');
    const [ubicacion, setUbicacion] = useState('');
    const [errorDeNombre, setErrorDeNombre] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);
    const [cambiandoEstado, setCambiandoEstado] = useState(false);

    const toast = useRef<Toast>(null);
    const permisos = usePermisos('inventario');
    /* Leer alcanza con `inventario/consultar`; administrar pide la clave propia del #86. */
    const puedeAdministrar = permisos.tiene('inventario/bodegas');

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            setBodegas(await bodegasService.listar());
            setErrorDeCarga(null);
        } catch (excepcion) {
            setBodegas([]);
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

    const mensajeDeGrillaVacia = errorDeCarga ? MENSAJE_NO_SE_PUDO_LEER : filtro.trim() ? MENSAJE_SIN_COINCIDENCIAS : MENSAJE_SIN_BODEGAS;

    const abrir = (bodega: Bodega | null) => {
        setEditando(bodega);
        setNombre(bodega?.nombre ?? '');
        setUbicacion(bodega?.ubicacion ?? '');
        setErrorDeNombre(null);
        setDialogoVisible(true);
    };

    const cerrar = () => {
        setDialogoVisible(false);
        setEditando(null);
    };

    /** Criterios 1, 2 y 5. */
    const guardar = async () => {
        if (!nombre.trim()) {
            setErrorDeNombre(MENSAJE_NOMBRE_REQUERIDO);
            return;
        }

        setGuardando(true);

        try {
            /*
             * En edición se manda el formulario completo: la ubicación vacía viaja como `''`, que la API
             * traduce a «borrar». Por eso el `PATCH` es parcial pero el formulario no lo es.
             */
            const guardada = editando
                ? await bodegasService.actualizar(editando.id, { nombre: nombre.trim(), ubicacion: ubicacion.trim() })
                : await bodegasService.crear({ nombre: nombre.trim(), ubicacion: ubicacion.trim() || undefined });

            toast.current?.show({ severity: 'success', summary: MENSAJE_BODEGA_GUARDADA, detail: guardada.nombre, life: 4000 });
            cerrar();
            await cargar();
        } catch (excepcion) {
            /* El diálogo no se cierra: el nombre repetido llega como 409 y se corrige sin reescribir todo. */
            toast.current?.show({ severity: 'error', summary: MENSAJE_BODEGA_FALLIDA, detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO), life: 8000 });
        } finally {
            setGuardando(false);
        }
    };

    /**
     * Criterio 3.
     *
     * La confirmación avisa de lo que el criterio no menciona: si la bodega es la predeterminada de
     * algún producto, desactivarla deja al consumo de repuestos (#70) sin bodega de salida.
     *
     * Y el literal del rechazo lo devuelve la API; el número de productos lo pone la pantalla **en una
     * segunda línea**, sin meterlo dentro del texto que el criterio exige.
     */
    const confirmarEstado = (bodega: Bodega) => {
        confirmDialog({
            message: (
                <div className="flex flex-column gap-2">
                    <span>{CONFIRMAR_CAMBIO_DE_ESTADO}</span>
                    {bodega.activo && bodega.productosPredeterminados > 0 && <small className="text-500">{avisoDePredeterminada(bodega.productosPredeterminados)}</small>}
                </div>
            ),
            header: bodega.activo ? 'Desactivar bodega' : 'Activar bodega',
            icon: 'pi pi-question-circle',
            acceptLabel: bodega.activo ? 'Desactivar' : 'Activar',
            rejectLabel: 'Cancelar',
            /* §11.1: `confirmDialog` no tiene tope de ancho propio. */
            style: { maxWidth: '32rem' },
            accept: async () => {
                setCambiandoEstado(true);

                try {
                    const actualizada = await bodegasService.cambiarEstado(bodega.id, !bodega.activo);
                    setBodegas((previas) => previas.map((item) => (item.id === actualizada.id ? actualizada : item)));
                    toast.current?.show({ severity: 'success', summary: MENSAJE_BODEGA_GUARDADA, detail: actualizada.nombre, life: 4000 });
                } catch (excepcion) {
                    toast.current?.show({
                        severity: 'error',
                        summary: detalleDelFallo(excepcion, MENSAJE_BODEGA_FALLIDA),
                        /* El «cuántos productos» del criterio 3, **aparte del literal**. */
                        detail: bodega.productosConExistencia > 0 ? `${bodega.productosConExistencia} producto(s) con existencia` : undefined,
                        life: 8000
                    });
                } finally {
                    setCambiandoEstado(false);
                }
            }
        });
    };

    const encabezado = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-column sm:flex-row sm:align-items-center sm:justify-content-between gap-3">
                <h5 className="m-0">Bodegas</h5>
                <div className="flex flex-wrap gap-2">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={filtro} onChange={(evento) => setFiltro(evento.target.value)} placeholder="Buscar" />
                    </span>
                    {puedeAdministrar && <Button label="Nueva bodega" icon="pi pi-plus" onClick={() => abrir(null)} />}
                </div>
            </div>
            {/*
              * §2.c: **no hay borrado**, y se dice. Un catálogo sin botón de eliminar y sin explicación
              * parece incompleto; con la explicación, es una decisión.
              */}
            <span className="text-500 text-sm">Las bodegas no se eliminan: se desactivan, para no perder sus movimientos históricos.</span>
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
                        value={bodegas}
                        loading={cargando || permisos.cargando}
                        dataKey="id"
                        header={encabezado}
                        filters={filtros}
                        globalFilterFields={['nombre', 'ubicacion']}
                        paginator
                        rows={10}
                        rowsPerPageOptions={[10, 25, 50]}
                        emptyMessage={mensajeDeGrillaVacia}
                        responsiveLayout="scroll"
                        sortField="nombre"
                        sortOrder={1}
                    >
                        <Column field="nombre" header="Bodega" sortable />
                        <Column field="ubicacion" header="Ubicación" body={(fila: Bodega) => fila.ubicacion ?? '—'} />
                        {/* Criterio 3: el conteo, al lado del estado, porque es lo que decide si se puede desactivar. */}
                        <Column
                            header="Existencias"
                            body={(fila: Bodega) => (
                                <div className="flex flex-column">
                                    <span>{fila.productosConExistencia} producto(s)</span>
                                    <small className="text-500">{fila.unidadesEnExistencia} unidades</small>
                                </div>
                            )}
                        />
                        <Column header="Estado" body={(fila: Bodega) => <Tag value={fila.activo ? 'Activa' : 'Inactiva'} severity={fila.activo ? 'success' : 'danger'} />} />
                        <Column
                            header="Acciones"
                            headerStyle={{ width: '14rem' }}
                            body={(fila: Bodega) =>
                                puedeAdministrar ? (
                                    <div className="flex align-items-center gap-2">
                                        <Button icon="pi pi-pencil" text size="small" onClick={() => abrir(fila)} tooltip="Editar" />
                                        <InputSwitch checked={fila.activo} onChange={() => confirmarEstado(fila)} disabled={cambiandoEstado} />
                                        {/*
                                          * Criterio 4: **donde estaría el botón de eliminar**, la razón
                                          * de que no esté. Sin esto la ausencia parece un olvido.
                                          */}
                                        {fila.tieneMovimientos && <i className="pi pi-lock text-500" title={MENSAJE_BODEGA_CON_MOVIMIENTOS} />}
                                    </div>
                                ) : null
                            }
                        />
                    </DataTable>
                </div>
            </div>

            {/* --- Alta y edición (criterios 1, 2 y 5) --- */}
            <Dialog
                header={editando ? `Editar ${editando.nombre}` : 'Nueva bodega'}
                visible={dialogoVisible}
                style={{ width: '32rem' }}
                breakpoints={{ '960px': '95vw' }}
                modal
                onHide={cerrar}
                footer={
                    <div className="flex justify-content-end gap-2">
                        <Button label="Cancelar" icon="pi pi-times" text onClick={cerrar} disabled={guardando} />
                        <Button label="Guardar" icon="pi pi-check" onClick={guardar} loading={guardando} />
                    </div>
                }
            >
                <div className="formgrid grid">
                    <div className="field col-12">
                        <label htmlFor="nombre">Nombre *</label>
                        {/* `maxLength` = el largo real de la columna. */}
                        <InputText id="nombre" value={nombre} onChange={(evento) => setNombre(evento.target.value)} maxLength={LARGOS_DE_BODEGA.nombre} className="w-full" />
                        {errorDeNombre && <small className="p-error block mt-1">{errorDeNombre}</small>}
                    </div>

                    <div className="field col-12">
                        <label htmlFor="ubicacion">Ubicación</label>
                        <InputText id="ubicacion" value={ubicacion} onChange={(evento) => setUbicacion(evento.target.value)} maxLength={LARGOS_DE_BODEGA.ubicacion} className="w-full" />
                    </div>

                    <div className="col-12">
                        {/*
                          * §2.a: **no hay campo de descripción** porque no hay columna. Se dice, en vez
                          * de mostrar un campo que no se guarda.
                          */}
                        <Message severity="info" className="w-full" text={AVISO_SIN_DESCRIPCION} />
                    </div>
                </div>
            </Dialog>
        </div>
    );
};

export default BodegasPage;
