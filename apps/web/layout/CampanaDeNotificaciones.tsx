'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from 'primereact/badge';
import { Button } from 'primereact/button';
import { OverlayPanel } from 'primereact/overlaypanel';
import { Toast } from 'primereact/toast';
import { ConfirmDialog, confirmDialog } from 'primereact/confirmdialog';
import { useRouter } from 'next/navigation';
import { Notificacion } from '@/types';
import {
    AVISO_BARRIDO_MANUAL,
    CONFIRMAR_MARCAR_TODAS,
    ETIQUETA_MARCAR_TODAS,
    ETIQUETA_SOLO_NO_LEIDAS,
    MENSAJE_MARCADA_FALLIDA,
    MENSAJE_NOTIFICACIONES_FALLIDAS,
    MENSAJE_SIN_NOTIFICACIONES,
    TITULO_NOTIFICACIONES,
    rutaDeLaReferencia
} from '../data/notificaciones';
import { notificacionesService } from '../services';

const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/**
 * La campana (#119).
 *
 * Cuatro decisiones que vienen del esquema y de los criterios:
 *
 * - **el contador es el de todas las no leídas**, no el de la página que está a la vista: lo devuelve el
 *   procedimiento;
 * - **el criterio 3 sólo navega cuando hay a dónde**: una `TablaReferencia` sin pantalla propia deja la
 *   fila sin enlace en vez de mandar a una ruta muerta;
 * - **el criterio 5 pide confirmación**, y acá `confirmDialog` sí sirve: no hay campo que llenar (§11.4);
 * - **de quién son las notificaciones lo decide la sesión**, no un parámetro.
 */
const CampanaDeNotificaciones = () => {
    const toast = useRef<Toast>(null);
    const panel = useRef<OverlayPanel>(null);
    const router = useRouter();

    const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
    const [noLeidas, setNoLeidas] = useState(0);
    const [soloNoLeidas, setSoloNoLeidas] = useState(false);
    const [cargando, setCargando] = useState(false);

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            /* Se piden pocas: la campana es un resumen, no la bandeja completa. */
            const pagina = await notificacionesService.listar({ soloNoLeidas, tamanioPagina: 15 });

            setNotificaciones(pagina.notificaciones);
            setNoLeidas(pagina.noLeidas);
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_NOTIFICACIONES_FALLIDAS, life: 5000 });
        } finally {
            setCargando(false);
        }
    }, [soloNoLeidas]);

    useEffect(() => {
        void cargar();
    }, [cargar]);

    const marcar = async (notificacion: Notificacion) => {
        if (notificacion.leida) {
            return;
        }

        try {
            const { noLeidas: restantes } = await notificacionesService.marcarLeida(notificacion.id);

            /* El contador lo dice el servidor; no se resta en el estado local. */
            setNoLeidas(restantes);
            setNotificaciones((previas) => previas.map((n) => (n.id === notificacion.id ? { ...n, leida: true } : n)));
        } catch {
            toast.current?.show({ severity: 'error', summary: MENSAJE_MARCADA_FALLIDA, life: 5000 });
        }
    };

    const abrir = async (notificacion: Notificacion) => {
        await marcar(notificacion);

        const ruta = rutaDeLaReferencia(notificacion.tablaReferencia, notificacion.registroReferenciaId);

        if (ruta) {
            panel.current?.hide();
            router.push(ruta);
        }
    };

    const marcarTodas = () => {
        confirmDialog({
            message: CONFIRMAR_MARCAR_TODAS,
            header: TITULO_NOTIFICACIONES,
            icon: 'pi pi-bell',
            acceptLabel: 'Marcar todas',
            rejectLabel: 'Cancelar',
            accept: () => {
                void (async () => {
                    const { noLeidas: restantes } = await notificacionesService.marcarTodasLeidas();

                    setNoLeidas(restantes);
                    await cargar();
                })();
            }
        });
    };

    return (
        <>
            <Toast ref={toast} />
            {/* `confirmDialog` necesita su anfitrión montado; acá sirve porque no hay campo que llenar (§11.4). */}
            <ConfirmDialog />

            <button
                type="button"
                className="p-link layout-topbar-button p-overlay-badge"
                onClick={(evento) => {
                    panel.current?.toggle(evento);
                    void cargar();
                }}
                title={TITULO_NOTIFICACIONES}
            >
                <i className="pi pi-bell" />
                {noLeidas > 0 && <Badge value={noLeidas} severity="danger" />}
                <span>{TITULO_NOTIFICACIONES}</span>
            </button>

            <OverlayPanel ref={panel} style={{ width: '28rem' }}>
                <div className="flex align-items-center justify-content-between mb-2">
                    <span className="font-bold">{TITULO_NOTIFICACIONES}</span>
                    <div className="flex gap-1">
                        <Button
                            label={ETIQUETA_SOLO_NO_LEIDAS}
                            size="small"
                            text={!soloNoLeidas}
                            onClick={() => setSoloNoLeidas((previo) => !previo)}
                        />
                        {noLeidas > 0 && <Button label={ETIQUETA_MARCAR_TODAS} icon="pi pi-check" size="small" text onClick={marcarTodas} />}
                    </div>
                </div>

                {/* Criterio 4, literal exacto. */}
                {notificaciones.length === 0 && !cargando && <div className="text-500 py-3">{MENSAJE_SIN_NOTIFICACIONES}</div>}

                <div className="flex flex-column gap-2" style={{ maxHeight: '24rem', overflowY: 'auto' }}>
                    {notificaciones.map((notificacion) => {
                        const navega = Boolean(rutaDeLaReferencia(notificacion.tablaReferencia, notificacion.registroReferenciaId));

                        return (
                            <div
                                key={notificacion.id}
                                className={`p-3 border-round ${notificacion.leida ? 'surface-50 text-500' : 'surface-100'} ${navega ? 'cursor-pointer' : ''}`}
                                onClick={() => void abrir(notificacion)}
                            >
                                <div className="flex align-items-center justify-content-between gap-2">
                                    <span className="text-sm font-medium">{notificacion.tipo ?? '—'}</span>
                                    {!notificacion.leida && <Badge severity="danger" />}
                                </div>
                                <div className="mt-1">{notificacion.mensaje}</div>
                                <div className="text-sm text-500 mt-1">{enFechaHora(notificacion.fechaGeneracion)}</div>
                            </div>
                        );
                    })}
                </div>

                <div className="text-sm text-500 mt-3">{AVISO_BARRIDO_MANUAL}</div>
            </OverlayPanel>
        </>
    );
};

export default CampanaDeNotificaciones;
