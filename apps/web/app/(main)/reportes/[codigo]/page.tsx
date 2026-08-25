'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Chart } from 'primereact/chart';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Skeleton } from 'primereact/skeleton';
import { SelectButton } from 'primereact/selectbutton';
import { FilaDeReporte, ReporteDelCatalogo } from '@/types';
import { reportesService } from '../../../../services';
import { usePermisos } from '../../../../hooks/usePermisos';
import { CONFIG_REPORTES } from '../config-reportes';
import { construirDatosDeGrafico } from '../construir-grafico';

const OPCIONES_DE_VISTA = [
    { label: 'Tabla', value: 'tabla' as const, icon: 'pi pi-table' },
    { label: 'Gráfico', value: 'grafico' as const, icon: 'pi pi-chart-bar' }
];

/**
 * #290: pantalla genérica para los 18 reportes sin gráfico (no REP-05/06/20, que tienen su
 * pantalla del #126, ni REP-21, que es una ficha de detalle en `../historial-vehiculo/page.tsx`).
 *
 * Se parametriza por `codigo` (el segmento de esta ruta) y lee de `CONFIG_REPORTES` qué filtros
 * mostrar y qué columnas pintar — ver el comentario de ese archivo para por qué sólo hay
 * `fechas`/`paginado` y no los seis filtros de `FiltroReporteDto`.
 *
 * Los botones de acción (Exportar CSV, y donde el #289 agregue "Imprimir/PDF") viven juntos en
 * `.reportes-acciones`, a la derecha del título — es el único lugar que ese tiquete necesita
 * tocar para agregar su botón.
 */

const TAMANIO_PAGINA = 20;

function comoFechaIso(fecha: Date | null): string | undefined {
    if (!fecha) {
        return undefined;
    }

    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
}

function formatearValor(valor: string | number | boolean | null | undefined, formato?: 'moneda' | 'entero' | 'fecha' | 'booleano'): string {
    if (valor === null || valor === undefined || valor === '') {
        return '—';
    }

    switch (formato) {
        case 'moneda':
            return new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 2 }).format(Number(valor));
        case 'entero':
            return new Intl.NumberFormat('es-CR').format(Number(valor));
        case 'fecha':
            return new Date(String(valor)).toLocaleString('es-CR');
        case 'booleano':
            return valor ? 'Sí' : 'No';
        default:
            return String(valor);
    }
}

const ReportePorCodigoPage = () => {
    const { puedeVer, cargando: cargandoPermisos } = usePermisos('reportes');
    const router = useRouter();
    const parametros = useParams();
    const codigo = String(parametros?.codigo ?? '').toUpperCase();
    const config = CONFIG_REPORTES[codigo];

    const [reporte, setReporte] = useState<ReporteDelCatalogo | null>(null);
    const [filas, setFilas] = useState<FilaDeReporte[] | null>(null);
    const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
    const [cargandoFilas, setCargandoFilas] = useState(false);
    const [exportando, setExportando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [desde, setDesde] = useState<Date | null>(null);
    const [hasta, setHasta] = useState<Date | null>(null);
    const [pagina, setPagina] = useState(1);
    const [vista, setVista] = useState<'tabla' | 'grafico'>('tabla');

    const tieneFechas = config?.filtros.includes('fechas') ?? false;
    const tienePaginado = config?.filtros.includes('paginado') ?? false;

    useEffect(() => {
        let vigente = true;

        reportesService
            .obtenerCatalogo()
            .then((catalogo) => {
                if (!vigente) return;
                setReporte(catalogo.find((r) => r.codigo === codigo) ?? null);
            })
            .finally(() => vigente && setCargandoCatalogo(false));

        return () => {
            vigente = false;
        };
    }, [codigo]);

    const filtro = useMemo(
        () => ({
            desde: tieneFechas ? comoFechaIso(desde) : undefined,
            hasta: tieneFechas ? comoFechaIso(hasta) : undefined,
            pagina: tienePaginado ? pagina : undefined,
            tamanioPagina: tienePaginado ? TAMANIO_PAGINA : undefined
        }),
        [tieneFechas, tienePaginado, desde, hasta, pagina]
    );

    useEffect(() => {
        if (!reporte?.ruta) {
            return;
        }

        let vigente = true;
        setCargandoFilas(true);
        setError(null);

        reportesService
            .obtenerFilas(reporte.ruta, filtro)
            .then((datos) => vigente && setFilas(datos))
            .catch((excepcion) => vigente && setError(excepcion instanceof Error ? excepcion.message : 'No se pudo cargar el reporte.'))
            .finally(() => vigente && setCargandoFilas(false));

        return () => {
            vigente = false;
        };
    }, [reporte?.ruta, filtro]);

    const datosDelGrafico = useMemo(() => {
        if (!config?.grafico || !filas) {
            return null;
        }

        return construirDatosDeGrafico(config.grafico, config.columnas, filas);
    }, [config, filas]);

    const urlImprimir = useMemo(() => {
        const params = new URLSearchParams();

        if (filtro.desde) params.set('desde', filtro.desde);
        if (filtro.hasta) params.set('hasta', filtro.hasta);
        if (filtro.pagina) params.set('pagina', String(filtro.pagina));
        if (filtro.tamanioPagina) params.set('tamanioPagina', String(filtro.tamanioPagina));

        const query = params.toString();

        return `/reportes/${codigo}/imprimir${query ? `?${query}` : ''}`;
    }, [codigo, filtro]);

    const exportarCsv = async () => {
        if (!reporte?.ruta) {
            return;
        }

        setExportando(true);

        try {
            const blob = await reportesService.descargarCsv(reporte.ruta, filtro);
            const url = URL.createObjectURL(blob);
            const enlace = document.createElement('a');

            enlace.href = url;
            enlace.download = `${reporte.ruta}.csv`;
            enlace.click();
            URL.revokeObjectURL(url);
        } catch {
            setError('No se pudo exportar el reporte a CSV.');
        } finally {
            setExportando(false);
        }
    };

    if (cargandoPermisos || cargandoCatalogo) {
        return <Skeleton width="100%" height="20rem" />;
    }

    if (!puedeVer) {
        return (
            <div className="card">
                <p className="m-0">No tiene permiso para consultar los reportes.</p>
            </div>
        );
    }

    if (!reporte || !reporte.ruta || !config) {
        return (
            <div className="card">
                <p className="m-0">El reporte «{codigo}» no existe o todavía no está implementado.</p>
                <Button label="Volver a Reportes" className="mt-3" onClick={() => router.push('/reportes')} />
            </div>
        );
    }

    return (
        <div className="card">
            <div className="flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
                <h5 className="m-0">
                    {reporte.codigo} — {reporte.nombre}
                </h5>

                <div className="reportes-acciones flex gap-2">
                    {config.grafico && <SelectButton value={vista} onChange={(e) => e.value && setVista(e.value)} options={OPCIONES_DE_VISTA} allowEmpty={false} />}
                    <Button icon="pi pi-download" label="Exportar CSV" outlined loading={exportando} onClick={exportarCsv} />
                    {/* #289: la vista de impresión recibe los mismos filtros que se ven en pantalla. */}
                    <Button icon="pi pi-print" label="Imprimir / PDF" outlined onClick={() => window.open(urlImprimir, '_blank')} />
                </div>
            </div>

            {(tieneFechas || tienePaginado) && (
                <div className="flex flex-wrap gap-3 mb-4">
                    {tieneFechas && (
                        <>
                            <div className="field m-0">
                                <label htmlFor="desde" className="block mb-1">
                                    Desde
                                </label>
                                <Calendar
                                    inputId="desde"
                                    value={desde}
                                    onChange={(e) => {
                                        setDesde((e.value as Date) ?? null);
                                        setPagina(1);
                                    }}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                />
                            </div>
                            <div className="field m-0">
                                <label htmlFor="hasta" className="block mb-1">
                                    Hasta
                                </label>
                                <Calendar
                                    inputId="hasta"
                                    value={hasta}
                                    onChange={(e) => {
                                        setHasta((e.value as Date) ?? null);
                                        setPagina(1);
                                    }}
                                    dateFormat="dd/mm/yy"
                                    showIcon
                                />
                            </div>
                        </>
                    )}
                </div>
            )}

            {error && <p className="text-red-500">{error}</p>}

            {vista === 'grafico' && config.grafico ? (
                cargandoFilas ? (
                    <Skeleton width="100%" height="20rem" />
                ) : (filas?.length ?? 0) === 0 ? (
                    <p className="text-500">Sin datos para los filtros seleccionados.</p>
                ) : (
                    datosDelGrafico && <Chart type={datosDelGrafico.type} data={datosDelGrafico.data} options={datosDelGrafico.options} style={{ maxHeight: '28rem' }} />
                )
            ) : (
                <DataTable
                    value={filas ?? []}
                    loading={cargandoFilas}
                    dataKey={config.columnas[0]?.campo ?? 'codigo'}
                    responsiveLayout="scroll"
                    emptyMessage="Sin datos para los filtros seleccionados."
                >
                    {config.columnas.map((columna) => (
                        <Column key={columna.campo} field={columna.campo} header={columna.header} body={(fila: FilaDeReporte) => formatearValor(fila[columna.campo], columna.formato)} />
                    ))}
                </DataTable>
            )}

            {tienePaginado && (
                <div className="flex justify-content-between align-items-center mt-3">
                    <Button icon="pi pi-chevron-left" label="Anterior" text disabled={pagina <= 1 || cargandoFilas} onClick={() => setPagina((p) => Math.max(1, p - 1))} />
                    <span>Página {pagina}</span>
                    <Button
                        icon="pi pi-chevron-right"
                        iconPos="right"
                        label="Siguiente"
                        text
                        disabled={cargandoFilas || (filas?.length ?? 0) < TAMANIO_PAGINA}
                        onClick={() => setPagina((p) => p + 1)}
                    />
                </div>
            )}
        </div>
    );
};

export default ReportePorCodigoPage;
