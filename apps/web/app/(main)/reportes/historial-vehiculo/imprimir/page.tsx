'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Message } from 'primereact/message';
import { HistorialCompletoVehiculo } from '@/types';
import { reportesService } from '../../../../../services';
import { usePermisos } from '../../../../../hooks/usePermisos';
import { useEncabezadoTaller } from '../../use-encabezado-taller';

/**
 * #289: vista de impresión de REP-21. No usa `VistaImpresionReporte` (esa es para una tabla
 * genérica) porque `sp_Reportes_HistorialVehiculo` devuelve una fila con cuatro listas anidadas
 * —misma forma que ya tiene `../page.tsx` (cuatro `DataTable`)—, así que esta vista repite esas
 * cuatro secciones con el mismo encabezado del taller y la misma hoja `@media print`.
 */

const SIN_DATOS = 'Sin datos para este vehículo.';

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

const ImprimirHistorialVehiculoPage = () => {
    const { puedeVer, cargando: cargandoPermisos } = usePermisos('reportes');
    const searchParams = useSearchParams();
    const vehiculoId = Number(searchParams?.get('vehiculoId'));
    const taller = useEncabezadoTaller();

    const [historial, setHistorial] = useState<HistorialCompletoVehiculo | null>(null);
    const [cargando, setCargando] = useState(true);
    const [fallo, setFallo] = useState(false);

    const cargar = useCallback(() => {
        if (!Number.isFinite(vehiculoId) || vehiculoId <= 0) {
            setCargando(false);
            return;
        }

        let vigente = true;
        setCargando(true);
        setFallo(false);

        reportesService
            .historialVehiculo(vehiculoId)
            .then((datos) => vigente && setHistorial(datos))
            .catch(() => {
                if (vigente) {
                    setHistorial(null);
                    setFallo(true);
                }
            })
            .finally(() => vigente && setCargando(false));

        return () => {
            vigente = false;
        };
    }, [vehiculoId]);

    useEffect(() => {
        cargar();
    }, [cargar]);

    if (cargandoPermisos) {
        return null;
    }

    if (!puedeVer) {
        return (
            <div className="card">
                <p className="m-0">No tiene permiso para consultar los reportes.</p>
            </div>
        );
    }

    if (!Number.isFinite(vehiculoId) || vehiculoId <= 0) {
        return (
            <div className="card">
                <p className="m-0">No se indicó un vehículo válido para imprimir.</p>
            </div>
        );
    }

    return (
        <div className="grid">
            <style jsx global>{`
                @media print {
                    .layout-sidebar,
                    .layout-topbar,
                    .layout-config,
                    .layout-config-button,
                    .no-imprimir {
                        display: none !important;
                    }

                    .layout-main-container,
                    .layout-main,
                    .layout-wrapper {
                        margin: 0 !important;
                        padding: 0 !important;
                    }

                    .documento {
                        box-shadow: none !important;
                        border: 0 !important;
                    }
                }
            `}</style>

            <div className="col-12 no-imprimir">
                <div className="flex gap-2 justify-content-end">
                    <Button label="Imprimir o guardar como PDF" icon="pi pi-print" onClick={() => window.print()} disabled={cargando || !historial} />
                    <Button label="Actualizar" icon="pi pi-refresh" outlined onClick={cargar} loading={cargando} />
                </div>
                {fallo && (
                    <div className="flex align-items-center gap-3 mt-3">
                        <Message severity="error" text="No se pudo cargar el historial para imprimir, intente nuevamente." />
                        <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={cargar} loading={cargando} />
                    </div>
                )}
                <Message severity="info" className="w-full mt-3 justify-content-start" text="Se abre el diálogo de impresión del navegador; desde ahí se puede guardar como PDF." />
            </div>

            {!fallo && (
                <div className="col-12">
                    <div className="card documento">
                        <div className="flex justify-content-between align-items-start">
                            <div>
                                <div className="text-xl font-bold">{taller?.nombreTaller ?? '—'}</div>
                                <div className="text-500 text-sm">{taller?.identificacionJuridica ?? ''}</div>
                                <div className="text-500 text-sm">{taller?.direccion ?? ''}</div>
                                <div className="text-500 text-sm">
                                    {taller?.telefono ?? ''} {taller?.correo ? `· ${taller.correo}` : ''}
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-500 text-sm">Reporte</div>
                                <div className="text-xl font-bold">REP-21 — Historial completo de vehículo</div>
                                <div className="text-500 text-sm">Generado: {new Date().toLocaleString('es-CR')}</div>
                            </div>
                        </div>

                        {cargando && <p className="mt-4">Cargando…</p>}

                        {!cargando && !historial && (
                            <div className="mt-4">
                                <Message severity="info" className="w-full justify-content-start" text={SIN_DATOS} />
                            </div>
                        )}

                        {!cargando && historial && (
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
                                        <Column field="fechaHoraIngreso" header="Fecha de ingreso" body={(f) => enFechaHora(f.fechaHoraIngreso)} />
                                        <Column field="kilometraje" header="Kilometraje" />
                                        <Column field="motivoVisita" header="Motivo de visita" />
                                    </DataTable>
                                </div>

                                <div className="col-12 lg:col-6">
                                    <h6>Diagnósticos</h6>
                                    <DataTable value={historial.diagnosticos} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                                        <Column field="fechaHora" header="Fecha" body={(f) => enFechaHora(f.fechaHora)} />
                                        <Column field="problemasEncontrados" header="Problemas encontrados" />
                                        <Column field="estado" header="Estado" />
                                    </DataTable>
                                </div>

                                <div className="col-12 lg:col-6">
                                    <h6>Servicios</h6>
                                    <DataTable value={historial.servicios} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                                        <Column field="nombre" header="Servicio" />
                                        <Column field="ordenTrabajo" header="Orden de trabajo" />
                                        <Column field="fecha" header="Fecha" body={(f) => enFechaHora(f.fecha)} />
                                    </DataTable>
                                </div>

                                <div className="col-12 lg:col-6">
                                    <h6>Repuestos</h6>
                                    <DataTable value={historial.repuestos} emptyMessage={SIN_DATOS} responsiveLayout="scroll" size="small">
                                        <Column field="nombre" header="Repuesto" />
                                        <Column field="cantidad" header="Cantidad" />
                                        <Column field="ordenTrabajo" header="Orden de trabajo" />
                                        <Column field="fecha" header="Fecha" body={(f) => enFechaHora(f.fecha)} />
                                    </DataTable>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default ImprimirHistorialVehiculoPage;
