'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Chart } from 'primereact/chart';
import { Skeleton } from 'primereact/skeleton';
import { FilaDeReporte, ReporteDelCatalogo } from '@/types';
import { reportesService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { CODIGOS_CON_GRAFICO, CONFIG_REPORTES, rutaFrontDelReporte, SECCIONES_REPORTES } from './config-reportes';
import { construirDatosDeGrafico } from './construir-grafico';

/**
 * RF-069 (#126) pedía "al menos tres reportes con gráfico" — ya se cumplía con REP-05/06/20. Esta
 * pantalla ahora muestra **todos** los reportes que tienen un `grafico` declarado en
 * `CONFIG_REPORTES` (`CODIGOS_CON_GRAFICO`), no sólo esos tres: cada tarjeta trae sus propias filas
 * (sin filtros, el rango completo) y las grafica con el mismo helper que usa el toggle
 * Tabla/Gráfico de la pantalla genérica (`construirDatosDeGrafico`). Agregar un gráfico a un
 * reporte nuevo es sólo declarar `grafico` en `config-reportes.ts` — esta pantalla lo recoge sola.
 *
 * El listado completo de los 21 (criterio 1 del #290) va debajo, agrupado por sección
 * (`SECCIONES_REPORTES`); los reportes sin gráfico enlazan a la pantalla genérica
 * (`./[codigo]/page.tsx`) y REP-21 a su propia ficha (`./historial-vehiculo/page.tsx`).
 */

const GraficoDeCarga = () => <Skeleton width="100%" height="16rem" />;

const TarjetaDeGrafico = ({ codigo }: { codigo: string }) => {
    const [reporte, setReporte] = useState<ReporteDelCatalogo | null>(null);
    const [filas, setFilas] = useState<FilaDeReporte[] | null>(null);
    const config = CONFIG_REPORTES[codigo];

    useEffect(() => {
        let vigente = true;

        reportesService
            .obtenerCatalogo()
            .then((catalogo) => vigente && setReporte(catalogo.find((r) => r.codigo === codigo) ?? null));

        return () => {
            vigente = false;
        };
    }, [codigo]);

    useEffect(() => {
        if (!reporte?.ruta) {
            return;
        }

        let vigente = true;

        reportesService
            .obtenerFilas(reporte.ruta, {})
            .then((datos) => vigente && setFilas(datos))
            .catch(() => vigente && setFilas([]));

        return () => {
            vigente = false;
        };
    }, [reporte?.ruta]);

    if (!config?.grafico) {
        return null;
    }

    return (
        <div className="col-12 lg:col-4">
            <div className="card h-full">
                <div className="flex justify-content-between align-items-start">
                    <h5>
                        {codigo} — {reporte?.nombre ?? '…'}
                    </h5>
                    <Button icon="pi pi-print" outlined text onClick={() => window.open(`/reportes/${codigo}/imprimir`, '_blank')} aria-label="Imprimir / PDF" />
                </div>
                {filas === null ? (
                    <GraficoDeCarga />
                ) : filas.length === 0 ? (
                    <p className="text-500">Sin datos para mostrar.</p>
                ) : (
                    (() => {
                        const datos = construirDatosDeGrafico(config.grafico!, config.columnas, filas);

                        return <Chart type={datos.type} data={datos.data} options={datos.options} />;
                    })()
                )}
            </div>
        </div>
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
            {CODIGOS_CON_GRAFICO.map((codigo) => (
                <TarjetaDeGrafico key={codigo} codigo={codigo} />
            ))}
            <div className="col-12">
                <ListadoDeCatalogo />
            </div>
        </div>
    );
};

export default ReportesPage;
