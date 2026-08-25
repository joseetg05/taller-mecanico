'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Chart } from 'primereact/chart';
import { Skeleton } from 'primereact/skeleton';
import { CategoriaDeOrdenes, ClienteConVisitas, ReporteDelCatalogo, VehiculoPorMarcaYModelo } from '@/types';
import { reportesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { rutaFrontDelReporte, SECCIONES_REPORTES } from './config-reportes';

/**
 * RF-069 (#126): "al menos tres reportes deberán incluir gráficos". Son los tres de este
 * bloque —REP-20, REP-06 y REP-05— porque ya existían en el #122/#123 y sus formas
 * (una categoría, un top de clientes, un cruce marca/modelo) son las que un gráfico de torta o
 * de barras explica mejor que una tabla.
 *
 * El listado completo de los 21 (criterio 1 del #290) va debajo de los tres gráficos, agrupado
 * por sección (`SECCIONES_REPORTES`); los 18 restantes enlazan a la pantalla genérica
 * (`./[codigo]/page.tsx`) y REP-21 a su propia ficha (`./historial-vehiculo/page.tsx`).
 */

const COLORES = ['#3B82F6', '#F59E0B', '#10B981', '#EF4444', '#8B5CF6', '#EC4899'];

const GraficoDeCarga = () => <Skeleton width="100%" height="16rem" />;

const GraficoEstadoDeOrdenes = () => {
    const [datos, setDatos] = useState<CategoriaDeOrdenes[] | null>(null);

    useEffect(() => {
        let vigente = true;

        reportesService
            .estadoDeOrdenes()
            .then((filas) => vigente && setDatos(filas))
            .catch(() => vigente && setDatos([]));

        return () => {
            vigente = false;
        };
    }, []);

    if (datos === null) {
        return <GraficoDeCarga />;
    }

    return (
        <Chart
            type="pie"
            data={{
                labels: datos.map((d) => d.categoria),
                datasets: [{ data: datos.map((d) => d.cantidad), backgroundColor: COLORES }]
            }}
        />
    );
};

const GraficoClientesConMasVisitas = () => {
    const [datos, setDatos] = useState<ClienteConVisitas[] | null>(null);

    useEffect(() => {
        let vigente = true;

        reportesService
            .clientesConMasVisitas()
            .then((filas) => vigente && setDatos(filas))
            .catch(() => vigente && setDatos([]));

        return () => {
            vigente = false;
        };
    }, []);

    if (datos === null) {
        return <GraficoDeCarga />;
    }

    return (
        <Chart
            type="bar"
            data={{
                labels: datos.map((d) => d.cliente),
                datasets: [{ label: 'Visitas', data: datos.map((d) => d.visitas), backgroundColor: '#3B82F6' }]
            }}
            options={{ plugins: { legend: { display: false } }, indexAxis: 'y' }}
        />
    );
};

const GraficoVehiculosPorMarcaYModelo = () => {
    const [datos, setDatos] = useState<VehiculoPorMarcaYModelo[] | null>(null);

    useEffect(() => {
        let vigente = true;

        reportesService
            .vehiculosPorMarcaYModelo()
            .then((filas) => vigente && setDatos(filas))
            .catch(() => vigente && setDatos([]));

        return () => {
            vigente = false;
        };
    }, []);

    if (datos === null) {
        return <GraficoDeCarga />;
    }

    return (
        <Chart
            type="bar"
            data={{
                labels: datos.map((d) => `${d.marca} ${d.modelo}`),
                datasets: [{ label: 'Vehículos', data: datos.map((d) => d.cantidadVehiculos), backgroundColor: '#10B981' }]
            }}
            options={{ plugins: { legend: { display: false } } }}
        />
    );
};

const ListadoDeCatalogo = () => {
    const [catalogo, setCatalogo] = useState<ReporteDelCatalogo[] | null>(null);

    useEffect(() => {
        let vigente = true;

        reportesService
            .obtenerCatalogo()
            .then((filas) => vigente && setCatalogo(filas))
            .catch(() => vigente && setCatalogo([]));

        return () => {
            vigente = false;
        };
    }, []);

    if (catalogo === null) {
        return <Skeleton width="100%" height="12rem" />;
    }

    const porCodigo = new Map(catalogo.map((r) => [r.codigo, r]));

    return (
        <div className="grid">
            {SECCIONES_REPORTES.map((seccion) => (
                <div className="col-12 md:col-6" key={seccion.titulo}>
                    <div className="card h-full">
                        <h5>{seccion.titulo}</h5>
                        <ul className="list-none p-0 m-0">
                            {seccion.codigos.map((codigo) => {
                                const reporte = porCodigo.get(codigo);

                                if (!reporte) {
                                    return null;
                                }

                                if (!reporte.ruta) {
                                    return (
                                        <li key={codigo} className="py-2 border-bottom-1 surface-border text-500">
                                            <b>{codigo}</b> — {reporte.nombre} <span className="text-sm">(sin implementar todavía)</span>
                                        </li>
                                    );
                                }

                                return (
                                    <li key={codigo} className="py-2 border-bottom-1 surface-border">
                                        <Link href={rutaFrontDelReporte(codigo)} className="no-underline">
                                            <b>{codigo}</b> — {reporte.nombre}
                                            {reporte.tieneGrafico && <span className="text-sm text-500"> (con gráfico)</span>}
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </div>
            ))}
        </div>
    );
};

const ReportesPage = () => {
    const { puedeVer, cargando } = usePermisos('reportes');

    if (cargando) {
        return null;
    }

    /* Esconder es comodidad, no seguridad: la API valida igual (mismo criterio que el panel). */
    if (!puedeVer) {
        return (
            <div className="card">
                <p className="m-0">No tiene permiso para consultar los reportes.</p>
            </div>
        );
    }

    return (
        <div className="grid">
            <div className="col-12 lg:col-4">
                <div className="card">
                    <div className="flex justify-content-between align-items-start">
                        <h5>REP-20 — Estado de órdenes</h5>
                        {/* #289: la vista de impresión reusa el mismo `ruta` del catálogo (estado-de-ordenes). */}
                        <Button icon="pi pi-print" outlined text onClick={() => window.open('/reportes/REP-20/imprimir', '_blank')} aria-label="Imprimir / PDF" />
                    </div>
                    <GraficoEstadoDeOrdenes />
                </div>
            </div>
            <div className="col-12 lg:col-4">
                <div className="card">
                    <div className="flex justify-content-between align-items-start">
                        <h5>REP-06 — Clientes con más visitas</h5>
                        <Button icon="pi pi-print" outlined text onClick={() => window.open('/reportes/REP-06/imprimir', '_blank')} aria-label="Imprimir / PDF" />
                    </div>
                    <GraficoClientesConMasVisitas />
                </div>
            </div>
            <div className="col-12 lg:col-4">
                <div className="card">
                    <div className="flex justify-content-between align-items-start">
                        <h5>REP-05 — Vehículos por marca y modelo</h5>
                        <Button icon="pi pi-print" outlined text onClick={() => window.open('/reportes/REP-05/imprimir', '_blank')} aria-label="Imprimir / PDF" />
                    </div>
                    <GraficoVehiculosPorMarcaYModelo />
                </div>
            </div>
            <div className="col-12">
                <ListadoDeCatalogo />
            </div>
        </div>
    );
};

export default ReportesPage;
