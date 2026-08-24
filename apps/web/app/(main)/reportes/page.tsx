'use client';

import React, { useEffect, useState } from 'react';
import { Chart } from 'primereact/chart';
import { Skeleton } from 'primereact/skeleton';
import { CategoriaDeOrdenes, ClienteConVisitas, VehiculoPorMarcaYModelo } from '@/types';
import { reportesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

/**
 * RF-069 (#126): "al menos tres reportes deberán incluir gráficos". Son los tres de este
 * bloque —REP-20, REP-06 y REP-05— porque ya existían en el #122/#123 y sus formas
 * (una categoría, un top de clientes, un cruce marca/modelo) son las que un gráfico de torta o
 * de barras explica mejor que una tabla.
 *
 * **No es la pantalla de los 21 reportes** (eso es `GET /reportes/catalogo`, sin pantalla propia
 * todavía — deuda declarada, `docs/DUDAS-121-136.md` sección #126). Es sólo estos tres, con su
 * gráfico, para cumplir el criterio.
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
                    <h5>REP-20 — Estado de órdenes</h5>
                    <GraficoEstadoDeOrdenes />
                </div>
            </div>
            <div className="col-12 lg:col-4">
                <div className="card">
                    <h5>REP-06 — Clientes con más visitas</h5>
                    <GraficoClientesConMasVisitas />
                </div>
            </div>
            <div className="col-12 lg:col-4">
                <div className="card">
                    <h5>REP-05 — Vehículos por marca y modelo</h5>
                    <GraficoVehiculosPorMarcaYModelo />
                </div>
            </div>
            <div className="col-12">
                <div className="card">
                    <p className="m-0">
                        El catálogo completo de los 21 reportes (RF-068) está disponible en la API (<code>GET /reportes/catalogo</code>), pero todavía no tiene pantalla propia para los 18 restantes — es deuda declarada de este bloque.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default ReportesPage;
