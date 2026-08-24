'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import { Toast } from 'primereact/toast';
import { FacturaParaImpresion } from '@/types';
import { AVISO_IMPRESION_NAVEGADOR, MARCA_ANULADA, MENSAJE_PDF_FALLIDO, SIN_FORMA_DE_PAGO } from '../../../../../data/facturas';
import { facturasService } from '../../../../../services';

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/**
 * La factura para imprimir (#109).
 *
 * **No se genera un PDF en el servidor y no se agregó ninguna librería.** El documento se arma acá
 * como HTML con una hoja de estilos de impresión y se manda a `window.print()`; el diálogo del sistema
 * ofrece «Guardar como PDF».
 *
 * La alternativa era Puppeteer en el servidor, que **arrastra Chromium (~300 MB)** por un documento de
 * una página. El costo honesto de esta salida está en el criterio 4: **el margen y el encabezado los
 * pone el diálogo del navegador**, no el sistema. La numeración y el contenido sí son idénticos.
 *
 * Todo llega en **una sola consulta**: un documento armado con tres llamadas puede quedar con la
 * cabecera de una factura y el detalle de otra.
 */
const ImprimirFacturaPage = () => {
    const toast = useRef<Toast>(null);
    const parametros = useParams();
    const facturaId = Number(parametros?.id);

    const [factura, setFactura] = useState<FacturaParaImpresion | null>(null);
    const [cargando, setCargando] = useState(true);
    const [fallo, setFallo] = useState(false);

    const cargar = useCallback(async () => {
        if (!Number.isFinite(facturaId)) {
            return;
        }

        setCargando(true);
        setFallo(false);

        try {
            setFactura(await facturasService.obtenerParaImpresion(facturaId));
        } catch {
            setFactura(null);
            setFallo(true);
        } finally {
            setCargando(false);
        }
    }, [facturaId]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    const moneda = factura?.taller.moneda ?? 'CRC';
    const enMoneda = (valor: number): string => valor.toLocaleString('es-CR', { style: 'currency', currency: moneda, minimumFractionDigits: 2 });

    return (
        <div className="grid">
            <Toast ref={toast} />

            {/*
              * La hoja de estilos de impresión. Lo que se esconde al imprimir es el marco de la
              * aplicación —menú, barra superior, botones—: en el papel sólo queda el documento.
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

                    /* Que la marca de anulada salga también en papel, no sólo en pantalla. */
                    .marca-anulada {
                        color: #b91c1c !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                }
            `}</style>

            <div className="col-12 no-imprimir">
                <div className="flex gap-2 justify-content-end">
                    <Button label="Imprimir o guardar como PDF" icon="pi pi-print" onClick={() => window.print()} disabled={!factura} />
                    <Button label="Actualizar" icon="pi pi-refresh" outlined onClick={() => void cargar()} loading={cargando} />
                </div>
                {/* Criterio 5: el literal exacto, y la factura no se toca. */}
                {fallo && (
                    <div className="flex align-items-center gap-3 mt-3">
                        <Message severity="error" text={MENSAJE_PDF_FALLIDO} />
                        <Button label="Reintentar" icon="pi pi-refresh" outlined onClick={() => void cargar()} loading={cargando} />
                    </div>
                )}
                <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_IMPRESION_NAVEGADOR} />
            </div>

            {factura && (
                <div className="col-12">
                    <div className="card documento">
                        {/* --- Encabezado: taller y logotipo --- */}
                        <div className="flex justify-content-between align-items-start">
                            <div className="flex gap-3 align-items-start">
                                {/*
                                 * Criterio 3 — el logotipo **si está configurado**. `RutaLogotipo` puede
                                 * ser nula o apuntar a un archivo que no existe: en los dos casos el
                                 * documento sale **sin logotipo y sin fallar**, que es lo que el criterio
                                 * pide. `onError` cubre el segundo caso.
                                 */}
                                {factura.taller.logotipo && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={factura.taller.logotipo}
                                        alt=""
                                        style={{ maxHeight: '4rem' }}
                                        onError={(evento) => {
                                            (evento.target as HTMLImageElement).style.display = 'none';
                                        }}
                                    />
                                )}
                                <div>
                                    <div className="text-xl font-bold">{factura.taller.nombre ?? '—'}</div>
                                    <div className="text-500 text-sm">{factura.taller.identificacion ?? ''}</div>
                                    <div className="text-500 text-sm">{factura.taller.direccion ?? ''}</div>
                                    <div className="text-500 text-sm">
                                        {factura.taller.telefono ?? ''} {factura.taller.correo ? `· ${factura.taller.correo}` : ''}
                                    </div>
                                </div>
                            </div>

                            <div className="text-right">
                                <div className="text-500 text-sm">Factura</div>
                                <div className="text-2xl font-bold">{factura.codigo}</div>
                                <div className="text-500 text-sm">{enFechaHora(factura.fechaHora)}</div>
                                <div className="text-500 text-sm">{factura.estado ?? ''}</div>
                            </div>
                        </div>

                        {/*
                         * Criterio 2 — **la anulada tiene que verse anulada en el papel.** Una franja
                         * con el motivo, no un `Tag` chico que se pierda al imprimir en blanco y negro.
                         */}
                        {factura.estaAnulada && (
                            <div className="marca-anulada border-2 border-round text-center my-4 p-3" style={{ borderColor: '#b91c1c' }}>
                                <div className="text-3xl font-bold tracking-widest">{MARCA_ANULADA}</div>
                                {factura.motivoAnulacion && <div className="mt-1">{factura.motivoAnulacion}</div>}
                            </div>
                        )}

                        {/* --- Cliente --- */}
                        <div className="mt-4 grid">
                            <div className="col-12 md:col-6">
                                <div className="text-500 text-sm">Cliente</div>
                                <div className="font-bold">{factura.cliente.nombre}</div>
                                <div className="text-sm">{factura.cliente.identificacion ?? ''}</div>
                                <div className="text-sm">{factura.cliente.direccion ?? ''}</div>
                                <div className="text-sm">
                                    {factura.cliente.telefono ?? ''} {factura.cliente.correo ? `· ${factura.cliente.correo}` : ''}
                                </div>
                            </div>
                            <div className="col-12 md:col-6 text-right">
                                <div className="text-500 text-sm">Forma de pago</div>
                                {/* §2.b: sin pagos no hay forma de pago, y se escribe en vez de dejarlo en blanco. */}
                                <div>{factura.formasDePago ?? SIN_FORMA_DE_PAGO}</div>
                                {(factura.origen.venta || factura.origen.ordenTrabajo) && (
                                    <>
                                        <div className="text-500 text-sm mt-2">Origen</div>
                                        <div>{factura.origen.ordenTrabajo ?? factura.origen.venta}</div>
                                    </>
                                )}
                                <div className="text-500 text-sm mt-2">Emitida por</div>
                                <div>{factura.usuarioEmite ?? '—'}</div>
                            </div>
                        </div>

                        {/* --- Detalle --- */}
                        {factura.servicios.length > 0 && (
                            <table className="w-full mt-4" style={{ borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr className="surface-100">
                                        <th className="text-left p-2">Servicio</th>
                                        <th className="text-right p-2">Cantidad</th>
                                        <th className="text-right p-2">Precio</th>
                                        <th className="text-right p-2">Importe</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {factura.servicios.map((linea) => (
                                        <tr key={`s-${linea.referenciaId}`} className="border-bottom-1 surface-border">
                                            <td className="p-2">{linea.nombre}</td>
                                            <td className="text-right p-2">{linea.cantidad}</td>
                                            <td className="text-right p-2">{enMoneda(linea.precioUnitario)}</td>
                                            <td className="text-right p-2">{enMoneda(linea.importe)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {factura.productos.length > 0 && (
                            <table className="w-full mt-4" style={{ borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr className="surface-100">
                                        <th className="text-left p-2">Producto</th>
                                        <th className="text-left p-2">Código</th>
                                        <th className="text-right p-2">Cantidad</th>
                                        <th className="text-right p-2">Precio</th>
                                        <th className="text-right p-2">Importe</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {factura.productos.map((linea) => (
                                        <tr key={`p-${linea.referenciaId}`} className="border-bottom-1 surface-border">
                                            <td className="p-2">{linea.nombre}</td>
                                            <td className="p-2">{linea.codigoInterno ?? ''}</td>
                                            <td className="text-right p-2">{linea.cantidad}</td>
                                            <td className="text-right p-2">{enMoneda(linea.precioUnitario)}</td>
                                            <td className="text-right p-2">{enMoneda(linea.importe)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {/* --- Totales --- */}
                        <div className="flex justify-content-end mt-4">
                            <div style={{ minWidth: '18rem' }}>
                                <div className="flex justify-content-between">
                                    <span>Subtotal</span>
                                    <span>{enMoneda(factura.subtotal)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Descuentos</span>
                                    <span>-{enMoneda(factura.descuentos)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Impuestos</span>
                                    <span>{enMoneda(factura.impuestos)}</span>
                                </div>
                                <div className="flex justify-content-between font-bold text-xl mt-2 pt-2 border-top-1 surface-border">
                                    <span>Total</span>
                                    <span>{enMoneda(factura.total)}</span>
                                </div>
                                <div className="flex justify-content-between">
                                    <span>Saldo pendiente</span>
                                    <span>{enMoneda(factura.saldoPendiente)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ImprimirFacturaPage;
