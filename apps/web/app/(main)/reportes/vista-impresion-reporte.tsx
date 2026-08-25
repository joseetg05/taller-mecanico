'use client';

import React from 'react';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import { ColumnaDeReporte } from './config-reportes';
import { ConfiguracionRespuesta } from '@/types';

/**
 * #289: vista de impresión genérica para cualquiera de los 20 reportes tabulares (los 17 de la
 * pantalla genérica del #290, más REP-05/06/20, que reusan el mismo `ruta` aunque su pantalla en
 * pantalla tenga gráfico). REP-21 no la usa — su forma (cuatro listas anidadas) no es una tabla,
 * tiene su propia vista de impresión en `historial-vehiculo/imprimir/page.tsx`.
 *
 * Mismo molde que `facturas/[id]/imprimir/page.tsx` (única referencia de "PDF" del proyecto,
 * ver `docs/DUDAS-289-292.md` #289): HTML + `@media print` + `window.print()`, sin librería
 * nueva ni cambio de backend — consume el mismo JSON que ya devuelve cada endpoint.
 */

export const SIN_DATOS_REPORTE = 'Sin datos para los filtros seleccionados.';

export type FilaImprimible = Record<string, string | number | boolean | null | undefined>;

function formatearValor(valor: string | number | boolean | null | undefined, formato?: ColumnaDeReporte['formato']): string {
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

export interface VistaImpresionReporteProps {
    /** p. ej. "REP-01 — Trabajos realizados por período". */
    titulo: string;
    columnas: ColumnaDeReporte[];
    filas: FilaImprimible[] | null;
    /** Se muestra debajo del título; por ejemplo "Desde 01/01/2026 hasta 31/01/2026". Vacío si no hay filtros. */
    filtrosResumen?: string;
    cargando: boolean;
    /** true cuando la carga de datos falló (criterio 5: no se imprime a medio armar). */
    fallo?: boolean;
    /** Datos del taller para el encabezado — null cuando `GET /api/configuracion` no está disponible para este usuario. */
    taller: ConfiguracionRespuesta | null;
    onReintentar?: () => void;
}

/**
 * Componente puro (sin `fetch`): la página que lo usa carga los datos y le pasa filas/columnas.
 * Así el mismo componente sirve para el reporte genérico y, en teoría, para cualquier otra
 * pantalla que ya tenga sus propias filas en memoria (los 3 reportes con gráfico del #126, si se
 * imprimen desde su propia data en vez de volver a pedirla).
 */
export const VistaImpresionReporte: React.FC<VistaImpresionReporteProps> = ({ titulo, columnas, filas, filtrosResumen, cargando, fallo, taller, onReintentar }) => {
    const hayFilas = (filas?.length ?? 0) > 0;

    return (
        <div className="grid">
            {/*
             * Misma hoja de `facturas/[id]/imprimir/page.tsx`: en papel sólo queda `.documento`,
             * el resto del marco de la aplicación (menú, topbar, botones) se esconde.
             */}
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
                    <Button label="Imprimir o guardar como PDF" icon="pi pi-print" onClick={() => window.print()} disabled={cargando || !hayFilas} />
                    {onReintentar && <Button label="Actualizar" icon="pi pi-refresh" outlined onClick={onReintentar} loading={cargando} />}
                </div>
                {fallo && (
                    <div className="flex align-items-center gap-3 mt-3">
                        <Message severity="error" text="No se pudo cargar el reporte para imprimir, intente nuevamente." />
                        {onReintentar && <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={onReintentar} loading={cargando} />}
                    </div>
                )}
                <Message
                    severity="info"
                    className="w-full mt-3 justify-content-start"
                    text="Se abre el diálogo de impresión del navegador; desde ahí se puede guardar como PDF."
                />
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
                                <div className="text-xl font-bold">{titulo}</div>
                                <div className="text-500 text-sm">Generado: {new Date().toLocaleString('es-CR')}</div>
                            </div>
                        </div>

                        {filtrosResumen && (
                            <div className="mt-3 text-sm">
                                <b>Filtros aplicados:</b> {filtrosResumen}
                            </div>
                        )}

                        {!filtrosResumen && <div className="mt-3 text-sm text-500">Sin filtros aplicados.</div>}

                        {cargando && <p className="mt-4">Cargando…</p>}

                        {!cargando && !hayFilas && (
                            <div className="mt-4">
                                <Message severity="info" className="w-full justify-content-start" text={SIN_DATOS_REPORTE} />
                            </div>
                        )}

                        {!cargando && hayFilas && (
                            <table className="w-full mt-4" style={{ borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr className="surface-100">
                                        {columnas.map((columna) => (
                                            <th key={columna.campo} className="text-left p-2">
                                                {columna.header}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filas?.map((fila, indice) => (
                                        <tr key={indice} className="border-bottom-1 surface-border">
                                            {columnas.map((columna) => (
                                                <td key={columna.campo} className="p-2">
                                                    {formatearValor(fila[columna.campo], columna.formato)}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default VistaImpresionReporte;
