'use client';

import React, { useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dropdown } from 'primereact/dropdown';
import { Message } from 'primereact/message';
import { Skeleton } from 'primereact/skeleton';
import { HistorialCompletoVehiculo, Vehiculo } from '@/types';
import { reportesService, vehiculosService } from '../../../../services';
import { usePermisos } from '../../../../hooks/usePermisos';

/**
 * REP-21 (#290): a diferencia de los otros 17 reportes sin pantalla, `sp_Reportes_HistorialVehiculo`
 * devuelve **una fila por vehículo** con cuatro listas anidadas (recepciones, diagnósticos,
 * servicios, repuestos armadas con `FOR JSON PATH`) — no calza con la tabla genérica de
 * `../[codigo]/page.tsx` (ver `docs/TIQUETE-290.md` §2.a), así que tiene su propia ficha con
 * cuatro secciones.
 */

const SIN_DATOS = 'Sin datos para este vehículo.';

const HistorialVehiculoPage = () => {
    const { puedeVer, cargando: cargandoPermisos } = usePermisos('reportes');

    const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
    const [cargandoVehiculos, setCargandoVehiculos] = useState(true);
    const [vehiculoId, setVehiculoId] = useState<number | null>(null);
    const [historial, setHistorial] = useState<HistorialCompletoVehiculo | null>(null);
    const [cargandoHistorial, setCargandoHistorial] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        vehiculosService
            .listar()
            .then(setVehiculos)
            .finally(() => setCargandoVehiculos(false));
    }, []);

    useEffect(() => {
        if (!vehiculoId) {
            setHistorial(null);
            return;
        }

        let vigente = true;
        setCargandoHistorial(true);
        setError(null);
        setHistorial(null);

        reportesService
            .historialVehiculo(vehiculoId)
            .then((datos) => vigente && setHistorial(datos))
            .catch((excepcion) => vigente && setError(excepcion instanceof Error ? excepcion.message : 'No se pudo cargar el historial.'))
            .finally(() => vigente && setCargandoHistorial(false));

        return () => {
            vigente = false;
        };
    }, [vehiculoId]);

    if (cargandoPermisos) {
        return <Skeleton width="100%" height="20rem" />;
    }

    if (!puedeVer) {
        return (
            <div className="card">
                <p className="m-0">No tiene permiso para consultar los reportes.</p>
            </div>
        );
    }

    return (
        <div className="card">
            <div className="flex justify-content-between align-items-start">
                <h5>REP-21 — Historial completo de vehículo</h5>
                {/* #289: la vista de impresión pide de nuevo el historial por vehículo, en una pestaña propia. */}
                <Button
                    icon="pi pi-print"
                    label="Imprimir / PDF"
                    outlined
                    disabled={!vehiculoId}
                    onClick={() => window.open(`/reportes/historial-vehiculo/imprimir?vehiculoId=${vehiculoId}`, '_blank')}
                />
            </div>

            <div className="field md:w-4">
                <label htmlFor="vehiculoId" className="block mb-1">
                    Vehículo
                </label>
                <Dropdown
                    inputId="vehiculoId"
                    value={vehiculoId}
                    options={vehiculos}
                    optionLabel="placa"
                    optionValue="id"
                    filter
                    placeholder={cargandoVehiculos ? 'Cargando...' : 'Seleccione un vehículo'}
                    disabled={cargandoVehiculos}
                    itemTemplate={(v: Vehiculo) => (
                        <span>
                            {v.placa} <span className="text-500">— {v.marca} {v.modelo}</span>
                        </span>
                    )}
                    onChange={(e) => setVehiculoId(e.value)}
                    className="w-full"
                />
            </div>

            {error && <Message severity="error" text={error} className="mt-3 w-full" />}

            {cargandoHistorial && <Skeleton width="100%" height="16rem" className="mt-4" />}

            {!cargandoHistorial && historial && (
                <div className="grid mt-3">
                    <div className="col-12">
                        <p className="mb-4">
                            <b>{historial.placa}</b> — {historial.marca} {historial.modelo} · Cliente: {historial.cliente} · Kilometraje actual: {historial.kilometrajeActual.toLocaleString('es-CR')} km
                        </p>
                    </div>

                    <div className="col-12 lg:col-6">
                        <h6>Recepciones</h6>
                        <DataTable value={historial.recepciones} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                            <Column field="codigo" header="Código" />
                            <Column field="fechaHoraIngreso" header="Fecha de ingreso" body={(f) => (f.fechaHoraIngreso ? new Date(f.fechaHoraIngreso).toLocaleString('es-CR') : '—')} />
                            <Column field="kilometraje" header="Kilometraje" />
                            <Column field="motivoVisita" header="Motivo de visita" />
                        </DataTable>
                    </div>

                    <div className="col-12 lg:col-6">
                        <h6>Diagnósticos</h6>
                        <DataTable value={historial.diagnosticos} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                            <Column field="fechaHora" header="Fecha" body={(f) => (f.fechaHora ? new Date(f.fechaHora).toLocaleString('es-CR') : '—')} />
                            <Column field="problemasEncontrados" header="Problemas encontrados" />
                            <Column field="estado" header="Estado" />
                        </DataTable>
                    </div>

                    <div className="col-12 lg:col-6">
                        <h6>Servicios</h6>
                        <DataTable value={historial.servicios} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                            <Column field="nombre" header="Servicio" />
                            <Column field="ordenTrabajo" header="Orden de trabajo" />
                            <Column field="fecha" header="Fecha" body={(f) => (f.fecha ? new Date(f.fecha).toLocaleString('es-CR') : '—')} />
                        </DataTable>
                    </div>

                    <div className="col-12 lg:col-6">
                        <h6>Repuestos</h6>
                        <DataTable value={historial.repuestos} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                            <Column field="nombre" header="Repuesto" />
                            <Column field="cantidad" header="Cantidad" />
                            <Column field="ordenTrabajo" header="Orden de trabajo" />
                            <Column field="fecha" header="Fecha" body={(f) => (f.fecha ? new Date(f.fecha).toLocaleString('es-CR') : '—')} />
                        </DataTable>
                    </div>
                </div>
            )}

            {!cargandoHistorial && !historial && vehiculoId && !error && <Message severity="info" text={SIN_DATOS} className="mt-3 w-full" />}
        </div>
    );
};

export default HistorialVehiculoPage;
