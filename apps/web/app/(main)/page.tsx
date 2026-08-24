'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Skeleton } from 'primereact/skeleton';
import { CONTEO_NO_DISPONIBLE, TARJETA_BAJO_MINIMO } from '../../data/inventario';
import { movimientosService } from '../../services';
import { usePermisos } from '../../hooks/usePermisos';

/**
 * La tarjeta de indicador del panel (#91, criterio 2).
 *
 * **Éste es el molde**, no sólo el número: el #119 y los tableros que vengan repiten esta forma
 * —conteo, ícono, ruta al detalle—. Por eso vive acá y no dentro de la pantalla de inventario.
 *
 * Dos reglas que la hacen segura:
 *
 * 1. **No bloquea el panel.** Si el endpoint falla, muestra un guion, no un error a pantalla
 *    completa: un indicador roto no puede dejar sin panel a quien entra a trabajar (§2.a).
 * 2. **Un solo endpoint** alimenta el conteo y el detalle. El conteo es el largo de la lista; pedir
 *    el número por un lado y la lista por otro los desincroniza.
 */
const TarjetaIndicador = ({
    titulo,
    icono,
    severidad,
    conteo,
    cargando,
    ruta
}: {
    titulo: string;
    icono: string;
    severidad: string;
    conteo: number | null;
    cargando: boolean;
    ruta: string;
}) => (
    <div className="col-12 md:col-6 lg:col-3">
        <div className="card mb-0">
            <div className="flex justify-content-between mb-3">
                <div>
                    <span className="block text-500 font-medium mb-3">{titulo}</span>
                    <div className="text-900 font-medium text-xl">
                        {cargando ? <Skeleton width="3rem" height="1.5rem" /> : conteo === null ? CONTEO_NO_DISPONIBLE : conteo}
                    </div>
                </div>
                <div className="flex align-items-center justify-content-center border-round" style={{ width: '2.5rem', height: '2.5rem', backgroundColor: severidad }}>
                    <i className={`${icono} text-xl`} />
                </div>
            </div>
            <Link href={ruta} className="text-primary font-medium no-underline">
                Ver detalle
            </Link>
        </div>
    </div>
);

const Dashboard = () => {
    const permisos = usePermisos('inventario');
    const puedeVerInventario = permisos.tiene('inventario/consultar');

    /* `null` es «no se pudo saber», que no es lo mismo que cero. El cero es un dato; el guion, un fallo. */
    const [bajoMinimo, setBajoMinimo] = useState<number | null>(null);
    const [cargando, setCargando] = useState(true);

    useEffect(() => {
        if (!puedeVerInventario) {
            setCargando(false);
            return;
        }

        let vigente = true;

        movimientosService
            .listarBajoMinimo()
            .then((lista) => {
                if (vigente) {
                    setBajoMinimo(lista.length);
                }
            })
            /* Se traga el error a propósito: el indicador se degrada, el panel no. */
            .catch(() => undefined)
            .finally(() => {
                if (vigente) {
                    setCargando(false);
                }
            });

        return () => {
            vigente = false;
        };
    }, [puedeVerInventario]);

    return (
        <div className="grid">
            {/*
             * La tarjeta sólo se ofrece a quien puede abrir el detalle. Esconderla es comodidad, no
             * seguridad —la API valida igual— pero ofrecer un enlace que va a dar 403 confunde (§6.4).
             */}
            {puedeVerInventario && (
                <TarjetaIndicador
                    titulo={TARJETA_BAJO_MINIMO}
                    icono="pi pi-exclamation-triangle text-orange-500"
                    severidad="var(--orange-100)"
                    conteo={bajoMinimo}
                    cargando={cargando}
                    ruta="/inventario/bajo-minimo"
                />
            )}

            <div className="col-12">
                <div className="card">
                    <h5>Dashboard</h5>
                    <p className="m-0">Pantalla inicial del sistema. Acá se irán agregando los módulos del taller.</p>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
