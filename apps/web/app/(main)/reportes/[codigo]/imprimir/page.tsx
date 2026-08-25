'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Skeleton } from 'primereact/skeleton';
import { FilaDeReporte, ReporteDelCatalogo } from '@/types';
import { reportesService } from '../../../../../services';
import { usePermisos } from '../../../../../hooks/usePermisos';
import { CONFIG_REPORTES } from '../../config-reportes';
import { useEncabezadoTaller } from '../../use-encabezado-taller';
import { VistaImpresionReporte } from '../../vista-impresion-reporte';

/**
 * #289: vista de impresión genérica de cualquiera de los 20 reportes tabulares (los 17 de la
 * pantalla genérica `../page.tsx` más REP-05/06/20, que también tienen `ruta` en el catálogo
 * aunque su pantalla normal tenga gráfico). Recibe los mismos filtros que el usuario aplicó en
 * la pantalla de origen por query string (`?desde=&hasta=&pagina=&tamanioPagina=`), para que lo
 * impreso coincida con lo que se estaba viendo — el mismo criterio que ya seguía el botón
 * "Exportar CSV".
 */

function enFechaLegible(iso: string | null | undefined): string {
    if (!iso) return '';

    const [anio, mes, dia] = iso.split('-');

    return `${dia}/${mes}/${anio}`;
}

const ImprimirReportePage = () => {
    const { puedeVer, cargando: cargandoPermisos } = usePermisos('reportes');
    const parametros = useParams();
    const searchParams = useSearchParams();
    const codigo = String(parametros?.codigo ?? '').toUpperCase();
    const config = CONFIG_REPORTES[codigo];
    const taller = useEncabezadoTaller();

    const [reporte, setReporte] = useState<ReporteDelCatalogo | null>(null);
    const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
    const [filas, setFilas] = useState<FilaDeReporte[] | null>(null);
    const [cargandoFilas, setCargandoFilas] = useState(false);
    const [fallo, setFallo] = useState(false);

    const desde = searchParams?.get('desde') ?? undefined;
    const hasta = searchParams?.get('hasta') ?? undefined;
    const pagina = searchParams?.get('pagina');
    const tamanioPagina = searchParams?.get('tamanioPagina');

    useEffect(() => {
        let vigente = true;

        reportesService
            .obtenerCatalogo()
            .then((catalogo) => vigente && setReporte(catalogo.find((r) => r.codigo === codigo) ?? null))
            .finally(() => vigente && setCargandoCatalogo(false));

        return () => {
            vigente = false;
        };
    }, [codigo]);

    const cargar = useCallback(() => {
        if (!reporte?.ruta) {
            return;
        }

        let vigente = true;
        setCargandoFilas(true);
        setFallo(false);

        reportesService
            .obtenerFilas(reporte.ruta, {
                desde,
                hasta,
                pagina: pagina ? Number(pagina) : undefined,
                tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined
            })
            .then((datos) => vigente && setFilas(datos))
            .catch(() => {
                if (vigente) {
                    setFilas(null);
                    setFallo(true);
                }
            })
            .finally(() => vigente && setCargandoFilas(false));

        return () => {
            vigente = false;
        };
    }, [reporte?.ruta, desde, hasta, pagina, tamanioPagina]);

    useEffect(() => {
        cargar();
    }, [cargar]);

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
            </div>
        );
    }

    const partesFiltro: string[] = [];

    if (desde) partesFiltro.push(`Desde ${enFechaLegible(desde)}`);
    if (hasta) partesFiltro.push(`Hasta ${enFechaLegible(hasta)}`);
    if (pagina) partesFiltro.push(`Página ${pagina}`);

    return (
        <VistaImpresionReporte
            titulo={`${reporte.codigo} — ${reporte.nombre}`}
            columnas={config.columnas}
            filas={filas}
            filtrosResumen={partesFiltro.join(' · ')}
            cargando={cargandoFilas}
            fallo={fallo}
            taller={taller}
            onReintentar={cargar}
        />
    );
};

export default ImprimirReportePage;
