'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Chart } from 'primereact/chart';
import { Skeleton } from 'primereact/skeleton';
import { CONTEO_NO_DISPONIBLE, TARJETA_BAJO_MINIMO } from '../../data/inventario';
import { citasService, movimientosService, reportesService } from '../../services';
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

/**
 * Indicador que cuenta una lista propia, sin pasar por un endpoint de conteo dedicado
 * (#127, PAN-02). Mismo molde que `TarjetaIndicador`, pero recibe la promesa directamente
 * en vez de repetir el `useEffect`/`try-catch` en cada llamador.
 */
const useConteo = (habilitado: boolean, pedirConteo: () => Promise<number>): { conteo: number | null; cargando: boolean } => {
    const [conteo, setConteo] = useState<number | null>(null);
    const [cargando, setCargando] = useState(true);

    useEffect(() => {
        if (!habilitado) {
            setCargando(false);
            return;
        }

        let vigente = true;
        setCargando(true);

        pedirConteo()
            .then((valor) => vigente && setConteo(valor))
            .catch(() => undefined)
            .finally(() => vigente && setCargando(false));

        return () => {
            vigente = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [habilitado]);

    return { conteo, cargando };
};

const GraficoDeCarga = () => <Skeleton width="100%" height="14rem" />;

/** PAN-03: gráfico de ventas, reusando REP-10 (ventas por categoría) tal cual está en `/reportes`. */
const GraficoVentasPorCategoria = () => {
    const [datos, setDatos] = useState<{ categoria: string; totalVendido: number }[] | null>(null);

    useEffect(() => {
        let vigente = true;

        reportesService
            .ventasPorCategoria()
            .then((filas) => vigente && setDatos(filas.map((f) => ({ categoria: f.categoria, totalVendido: f.totalVendido }))))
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
            data={{ labels: datos.map((d) => d.categoria), datasets: [{ label: 'Total vendido', data: datos.map((d) => d.totalVendido), backgroundColor: '#3B82F6' }] }}
            options={{ plugins: { legend: { display: false } } }}
        />
    );
};

/** PAN-03: gráfico de servicios, reusando REP-04 (servicios más solicitados). */
const GraficoServiciosMasSolicitados = () => {
    const [datos, setDatos] = useState<{ servicio: string; vecesSolicitado: number }[] | null>(null);

    useEffect(() => {
        let vigente = true;

        reportesService
            .serviciosMasSolicitados()
            .then((filas) => vigente && setDatos(filas.map((f) => ({ servicio: f.servicio, vecesSolicitado: f.vecesSolicitado }))))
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
            data={{ labels: datos.map((d) => d.servicio), datasets: [{ label: 'Veces solicitado', data: datos.map((d) => d.vecesSolicitado), backgroundColor: '#10B981' }] }}
            options={{ plugins: { legend: { display: false } }, indexAxis: 'y' }}
        />
    );
};

const Dashboard = () => {
    const permisosInventario = usePermisos('inventario');
    const puedeVerInventario = permisosInventario.tiene('inventario/consultar');

    const permisosCitas = usePermisos('citas');
    const puedeVerCitas = permisosCitas.tiene('citas/consultar');

    const permisosOrdenes = usePermisos('ordenes');
    const puedeVerOrdenes = permisosOrdenes.tiene('ordenes/consultar');

    const permisosFacturas = usePermisos('facturas');
    const puedeVerFacturas = permisosFacturas.tiene('facturas/consultar');

    const permisosReportes = usePermisos('reportes');
    const puedeVerReportes = permisosReportes.tiene('reportes/consultar');

    /* `null` es «no se pudo saber», que no es lo mismo que cero. El cero es un dato; el guion, un fallo. */
    const [bajoMinimo, setBajoMinimo] = useState<number | null>(null);
    const [cargandoBajoMinimo, setCargandoBajoMinimo] = useState(true);

    useEffect(() => {
        if (!puedeVerInventario) {
            setCargandoBajoMinimo(false);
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
                    setCargandoBajoMinimo(false);
                }
            });

        return () => {
            vigente = false;
        };
    }, [puedeVerInventario]);

    /* Citas del día: mismo filtro desde/hasta con la fecha de hoy, en hora del taller. */
    const hoy = new Date().toISOString().slice(0, 10);
    const { conteo: citasHoy, cargando: cargandoCitas } = useConteo(puedeVerCitas, async () => (await citasService.listar({ desde: hoy, hasta: hoy })).length);

    const { conteo: ordenesPendientesYAtrasadas, cargando: cargandoOrdenes } = useConteo(puedeVerOrdenes, async () => {
        const filas = await reportesService.estadoDeOrdenes();

        return filas.filter((f) => f.categoria === 'Pendiente' || f.categoria === 'Atrasada').reduce((suma, f) => suma + f.cantidad, 0);
    });

    const { conteo: facturasPendientes, cargando: cargandoFacturas } = useConteo(puedeVerFacturas, async () => (await reportesService.facturasPendientesDePago()).length);

    return (
        <div className="grid">
            {/*
             * Cada tarjeta sólo se ofrece a quien puede abrir el detalle. Esconderla es comodidad, no
             * seguridad —la API valida igual— pero ofrecer un enlace que va a dar 403 confunde (§6.4).
             */}
            {puedeVerInventario && (
                <TarjetaIndicador
                    titulo={TARJETA_BAJO_MINIMO}
                    icono="pi pi-exclamation-triangle text-orange-500"
                    severidad="var(--orange-100)"
                    conteo={bajoMinimo}
                    cargando={cargandoBajoMinimo}
                    ruta="/inventario/bajo-minimo"
                />
            )}

            {puedeVerCitas && (
                <TarjetaIndicador titulo="Citas de hoy" icono="pi pi-calendar text-blue-500" severidad="var(--blue-100)" conteo={citasHoy} cargando={cargandoCitas} ruta="/citas" />
            )}

            {puedeVerOrdenes && (
                <TarjetaIndicador
                    titulo="Órdenes pendientes y atrasadas"
                    icono="pi pi-wrench text-orange-500"
                    severidad="var(--orange-100)"
                    conteo={ordenesPendientesYAtrasadas}
                    cargando={cargandoOrdenes}
                    ruta="/ordenes"
                />
            )}

            {puedeVerFacturas && (
                <TarjetaIndicador
                    titulo="Facturas pendientes de pago"
                    icono="pi pi-receipt text-red-500"
                    severidad="var(--red-100)"
                    conteo={facturasPendientes}
                    cargando={cargandoFacturas}
                    ruta="/facturas"
                />
            )}

            {/* PAN-03: "gráficos de ventas y servicios". Reusan REP-10 y REP-04 tal cual el #126. */}
            {puedeVerReportes && (
                <>
                    <div className="col-12 lg:col-6">
                        <div className="card">
                            <h5>Ventas por categoría</h5>
                            <GraficoVentasPorCategoria />
                        </div>
                    </div>
                    <div className="col-12 lg:col-6">
                        <div className="card">
                            <h5>Servicios más solicitados</h5>
                            <GraficoServiciosMasSolicitados />
                        </div>
                    </div>
                </>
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
