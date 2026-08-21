'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Divider } from 'primereact/divider';
import { Message } from 'primereact/message';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { Button } from 'primereact/button';
import { CambioDeEstado, DiagnosticoDelHistorial, HistorialDelVehiculo as Historial, KilometrajeRegistrado, LineaDeOrden, OrdenDelHistorial, Vehiculo } from '@/types';
import { enColones, enFechaHora } from '../../../data/clientes';
import {
    ETIQUETA_PRECIO_APLICADO,
    HISTORIAL_SIN_PERMISO,
    MENSAJE_HISTORIAL_FALLIDO,
    MENSAJE_SIN_HISTORIAL,
    SIN_DIAGNOSTICOS,
    SIN_KILOMETRAJES
} from '../../../data/vehiculos';
import { ErrorHttp, vehiculosService } from '../../../services';

/**
 * Historial del vehículo (#47): los cinco bloques del criterio 1 —servicios, diagnósticos,
 * reparaciones, repuestos y kilometrajes— de más reciente a más antiguo.
 *
 * Va en un diálogo sobre la grilla, por la convención del proyecto: una pantalla por módulo y
 * el detalle dentro de la lista. Es el mismo patrón que el historial del cliente (#43).
 *
 * **Servicios, reparaciones y repuestos no son tres pestañas.** No son tres cosas paralelas:
 * una reparación **es** una orden de trabajo, y sus servicios y repuestos son su detalle. El
 * criterio 1 los enumera, no los separa en pestañas — ponerlos aparte obligaría a mostrar el
 * mismo servicio dos veces y a perder de qué orden es. Van como la fila expandible de su
 * orden, que es el criterio 2: «ver su detalle completo sin salir del contexto».
 *
 * Y todo el detalle **ya viene cargado** en la única llamada: abrir una orden no va al
 * servidor.
 */

const columnaTexto = (valor: string | number | null | undefined) => (valor === null || valor === undefined || valor === '' ? <span className="text-500">—</span> : <span>{valor}</span>);

export interface HistorialDelVehiculoProps {
    /** El vehículo cuyo historial se muestra, o `null` con el diálogo cerrado. */
    vehiculo: Vehiculo | null;
    onHide: () => void;
}

const VACIO: Historial = { ordenes: [], diagnosticos: [], kilometrajes: [], kilometrajeActual: null };

const HistorialDelVehiculo = ({ vehiculo, onHide }: HistorialDelVehiculoProps) => {
    const [historial, setHistorial] = useState<Historial>(VACIO);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ordenesExpandidas, setOrdenesExpandidas] = useState<OrdenDelHistorial[]>([]);

    /**
     * Un 403 no es un fallo: es «falta `ordenes/consultar`». Se distingue porque el texto que
     * corresponde es otro — decir 'no se pudo cargar' sobre un permiso que falta manda a
     * buscar un problema que no existe.
     */
    const cargar = useCallback(async (id: number) => {
        setCargando(true);
        setError(null);
        setOrdenesExpandidas([]);

        try {
            setHistorial(await vehiculosService.listarHistorial(id));
        } catch (excepcion) {
            setHistorial(VACIO);

            if (excepcion instanceof ErrorHttp && excepcion.estado === 403) {
                setError(HISTORIAL_SIN_PERMISO);
            } else if (excepcion instanceof ErrorHttp && excepcion.estado < 500) {
                setError(excepcion.message);
            } else {
                setError(MENSAJE_HISTORIAL_FALLIDO);
            }
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => {
        if (vehiculo) {
            cargar(vehiculo.id);
        }
    }, [vehiculo, cargar]);

    /**
     * El detalle de una orden: sus servicios, sus repuestos y sus cambios de estado. Criterio
     * 2, y ya está en memoria.
     */
    const detalleDeLaOrden = (orden: OrdenDelHistorial) => (
        <div className="p-3">
            {orden.observaciones && <p className="mt-0 text-700">{orden.observaciones}</p>}

            <h6 className="mt-0 mb-2">Servicios</h6>
            <DataTable value={orden.servicios} dataKey="id" emptyMessage="Esta orden no tiene servicios cargados." responsiveLayout="scroll">
                <Column field="descripcion" header="Servicio" body={(l: LineaDeOrden) => columnaTexto(l.descripcion)} />
                <Column field="cantidad" header="Cantidad" align="right" style={{ width: '8rem' }} />
                {/*
                  * Criterio 4: el rótulo dice **precio aplicado**, no 'precio'. Es el de la
                  * línea, el que se cobró ese día — el del catálogo hoy puede ser otro.
                  */}
                <Column field="precioUnitario" header={ETIQUETA_PRECIO_APLICADO} align="right" style={{ width: '11rem' }} body={(l: LineaDeOrden) => enColones(l.precioUnitario)} />
                <Column field="subtotal" header="Subtotal" align="right" style={{ width: '10rem' }} body={(l: LineaDeOrden) => enColones(l.subtotal)} />
            </DataTable>

            <Divider />

            <h6 className="mt-0 mb-2">Repuestos utilizados</h6>
            <DataTable value={orden.repuestos} dataKey="id" emptyMessage="Esta orden no tiene repuestos cargados." responsiveLayout="scroll">
                <Column field="codigoInterno" header="Código" style={{ width: '9rem' }} body={(l: LineaDeOrden) => columnaTexto(l.codigoInterno)} />
                <Column field="descripcion" header="Repuesto" body={(l: LineaDeOrden) => columnaTexto(l.descripcion)} />
                <Column field="cantidad" header="Cantidad" align="right" style={{ width: '8rem' }} />
                <Column field="precioUnitario" header={ETIQUETA_PRECIO_APLICADO} align="right" style={{ width: '11rem' }} body={(l: LineaDeOrden) => enColones(l.precioUnitario)} />
                <Column field="subtotal" header="Subtotal" align="right" style={{ width: '10rem' }} body={(l: LineaDeOrden) => enColones(l.subtotal)} />
            </DataTable>

            {orden.repuestos.length > 0 && <small className="text-500 block mt-2">El precio mostrado es el aplicado en esa orden, no el vigente hoy.</small>}

            {orden.estados.length > 0 && (
                <>
                    <Divider />
                    <h6 className="mt-0 mb-2">Cambios de estado</h6>
                    <DataTable value={orden.estados} dataKey="id" responsiveLayout="scroll">
                        <Column field="fecha" header="Fecha" style={{ width: '14rem' }} body={(c: CambioDeEstado) => enFechaHora(c.fecha)} />
                        <Column field="estado" header="Estado" style={{ width: '12rem' }} body={(c: CambioDeEstado) => <Tag value={c.estado ?? '—'} severity="info" />} />
                        <Column field="observaciones" header="Observaciones" body={(c: CambioDeEstado) => columnaTexto(c.observaciones)} />
                    </DataTable>
                </>
            )}
        </div>
    );

    return (
        <Dialog
            visible={vehiculo !== null}
            onHide={onHide}
            header={vehiculo ? `Historial de ${vehiculo.placa} — ${vehiculo.marca ?? ''} ${vehiculo.modelo ?? ''}`.trim() : 'Historial'}
            modal
            style={{ width: '72rem' }}
            breakpoints={{ '1200px': '95vw' }}
            draggable={false}
        >
            {vehiculo && (
                <>
                    {/*
                      * Criterio 5: el mensaje en la pantalla, con qué reintentar. El 403 no
                      * ofrece reintentar — volver a pedirlo va a dar 403 otra vez.
                      */}
                    {error && (
                        <Message
                            severity={error === HISTORIAL_SIN_PERMISO ? 'info' : 'error'}
                            className="w-full mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center justify-content-between gap-3 w-full">
                                    <span>{error}</span>
                                    {error !== HISTORIAL_SIN_PERMISO && <Button label="Reintentar" icon="pi pi-refresh" size="small" onClick={() => cargar(vehiculo.id)} loading={cargando} />}
                                </div>
                            }
                        />
                    )}

                    {!error && (
                        <TabView>
                            {/*
                              * «Reparaciones» es el bloque de órdenes, y sus servicios y
                              * repuestos son su detalle expandible: una reparación **es** una
                              * orden, no algo paralelo a ella.
                              */}
                            <TabPanel header="Reparaciones" leftIcon="pi pi-wrench mr-2">
                                <DataTable
                                    value={historial.ordenes}
                                    loading={cargando}
                                    dataKey="id"
                                    emptyMessage={MENSAJE_SIN_HISTORIAL}
                                    responsiveLayout="scroll"
                                    expandedRows={ordenesExpandidas}
                                    onRowToggle={(e) => setOrdenesExpandidas(e.data as OrdenDelHistorial[])}
                                    rowExpansionTemplate={detalleDeLaOrden}
                                >
                                    <Column expander style={{ width: '3rem' }} />
                                    <Column field="codigo" header="Orden" sortable style={{ width: '12rem' }} />
                                    <Column field="fechaApertura" header="Fecha" sortable style={{ width: '13rem' }} body={(o: OrdenDelHistorial) => enFechaHora(o.fechaApertura)} />
                                    <Column field="prioridad" header="Prioridad" sortable style={{ width: '8rem' }} />
                                    <Column field="estado" header="Estado" sortable body={(o: OrdenDelHistorial) => <Tag value={o.estado ?? '—'} severity="info" />} />
                                    {/* `null` es un guion y nunca un `0`: ver el criterio 3 del #43. */}
                                    <Column field="total" header="Total del trabajo" sortable align="right" style={{ width: '11rem' }} body={(o: OrdenDelHistorial) => enColones(o.total)} />
                                </DataTable>
                            </TabPanel>

                            <TabPanel header="Diagnósticos" leftIcon="pi pi-search mr-2">
                                <DataTable value={historial.diagnosticos} loading={cargando} dataKey="id" emptyMessage={SIN_DIAGNOSTICOS} responsiveLayout="scroll">
                                    <Column field="fecha" header="Fecha" sortable style={{ width: '13rem' }} body={(d: DiagnosticoDelHistorial) => enFechaHora(d.fecha)} />
                                    <Column field="codigoRecepcion" header="Recepción" sortable style={{ width: '12rem' }} />
                                    <Column field="problemasEncontrados" header="Problemas encontrados" body={(d: DiagnosticoDelHistorial) => columnaTexto(d.problemasEncontrados)} />
                                    <Column field="recomendaciones" header="Recomendaciones" body={(d: DiagnosticoDelHistorial) => columnaTexto(d.recomendaciones)} />
                                    <Column field="estado" header="Estado" sortable style={{ width: '10rem' }} body={(d: DiagnosticoDelHistorial) => <Tag value={d.estado ?? '—'} severity="info" />} />
                                    <Column field="costoEstimado" header="Costo estimado" align="right" style={{ width: '11rem' }} body={(d: DiagnosticoDelHistorial) => enColones(d.costoEstimado)} />
                                </DataTable>
                            </TabPanel>

                            <TabPanel header="Kilometrajes" leftIcon="pi pi-chart-line mr-2">
                                {/*
                                  * La serie **se deriva de las recepciones**: no hay tabla de
                                  * historial de kilometraje en el esquema y
                                  * `Vehiculos.KilometrajeActual` se sobrescribe. Se dice acá,
                                  * en la pantalla, para que nadie lea la lista como si fuera
                                  * un registro completo de odómetro.
                                  */}
                                <div className="flex flex-wrap align-items-center justify-content-between gap-2 mb-3 p-3 border-round surface-100">
                                    <span className="font-medium">Kilometraje actual (ficha del vehículo)</span>
                                    <span className="text-xl font-bold">
                                        {historial.kilometrajeActual === null ? <span className="text-500">—</span> : `${historial.kilometrajeActual.toLocaleString('es-CR')} km`}
                                    </span>
                                </div>

                                <DataTable value={historial.kilometrajes} loading={cargando} dataKey="recepcionId" emptyMessage={SIN_KILOMETRAJES} responsiveLayout="scroll">
                                    <Column field="fecha" header="Fecha de ingreso" sortable style={{ width: '15rem' }} body={(k: KilometrajeRegistrado) => enFechaHora(k.fecha)} />
                                    <Column field="codigoRecepcion" header="Recepción" sortable />
                                    <Column field="kilometraje" header="Kilometraje" sortable align="right" body={(k: KilometrajeRegistrado) => `${k.kilometraje.toLocaleString('es-CR')} km`} />
                                </DataTable>

                                <small className="text-500 block mt-2">
                                    La serie se toma de los kilometrajes anotados al recibir el vehículo. El esquema no guarda un historial de odómetro aparte.
                                </small>
                            </TabPanel>
                        </TabView>
                    )}
                </>
            )}
        </Dialog>
    );
};

export default HistorialDelVehiculo;
