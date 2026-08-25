'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Chart } from 'primereact/chart';
import { Skeleton } from 'primereact/skeleton';
import { CONTEO_NO_DISPONIBLE, TARJETA_BAJO_MINIMO } from '../../data/inventario';
import { citasService, movimientosService, ordenesService, reportesService } from '../../services';
import { usePermisos } from '../../hooks/usePermisos';
import { useSesion } from '../../layout/context/sesioncontext';

/**
 * Fecha de HOY en formato `AAAA-MM-DD`, sin pasar por UTC (#291).
 *
 * `getFullYear`/`getMonth`/`getDate` leen la fecha en la **zona horaria local del
 * navegador** (la del taller); `toISOString` la convierte primero a UTC y, en cualquier
 * zona detrás de UTC (Costa Rica, UTC-6), eso adelanta la fecha después de las 18:00 —
 * el mismo bug ya documentado y corregido varias veces en `docs/REVISION-GENERAL-HALLAZGOS.md`.
 * Mismo patrón que ya usan `ventas/page.tsx`, `compras/page.tsx`, etc.
 */
const formatoFecha = (valor: Date): string => {
    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');

    return `${valor.getFullYear()}-${mes}-${dia}`;
};

/** Estados terminales de una orden: ni "en taller" ni "pendiente" cuentan más allá de éstos. */
const ESTADOS_TERMINALES = ['cancelada', 'entregada', 'facturada'];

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

    const permisosVentas = usePermisos('ventas');
    const puedeVerVentas = permisosVentas.tiene('ventas/consultar');

    /*
     * #291: "trabajos asignados" es sólo para un empleado que **es mecánico** (criterio 4). Todo
     * usuario tiene `empleadoId` (`Usuarios.EmpleadoID` es `NOT NULL`), así que ese dato solo no
     * alcanza para distinguir al Administrador o un Cajero de un mecánico real: se cruza contra
     * el mismo catálogo que ya usa la asignación de mecánicos de una orden (#67,
     * `listarMecanicosAsignables`, que filtra por puesto). Empieza en `false` a propósito: la
     * tarjeta nunca aparece antes de confirmar que sí es mecánico (nunca "aparece y desaparece").
     */
    const { usuario } = useSesion();
    const empleadoId = usuario?.empleadoId ?? null;
    const [esMecanico, setEsMecanico] = useState(false);

    useEffect(() => {
        if (!empleadoId || !puedeVerOrdenes) {
            setEsMecanico(false);
            return;
        }

        let vigente = true;

        ordenesService
            .listarMecanicosAsignables()
            .then((lista) => vigente && setEsMecanico(lista.some((m) => m.empleadoId === empleadoId)))
            .catch(() => undefined);

        return () => {
            vigente = false;
        };
    }, [empleadoId, puedeVerOrdenes]);

    const puedeVerTrabajosAsignados = esMecanico;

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

    /*
     * Citas del día: mismo filtro desde/hasta con la fecha de hoy, en hora del taller.
     *
     * `toISOString()` convertía primero a UTC: detrás de UTC (Costa Rica) eso mostraba "hoy"
     * como el día anterior después de las 18:00 — el mismo bug de `REVISION-GENERAL-HALLAZGOS.md`
     * que el #291 tuvo que evitar en las tarjetas nuevas. Se corrige acá de paso (`formatoFecha`).
     */
    const hoy = formatoFecha(new Date());
    const { conteo: citasHoy, cargando: cargandoCitas } = useConteo(puedeVerCitas, async () => (await citasService.listar({ desde: hoy, hasta: hoy })).length);

    const { conteo: ordenesPendientesYAtrasadas, cargando: cargandoOrdenes } = useConteo(puedeVerOrdenes, async () => {
        const filas = await reportesService.estadoDeOrdenes();

        return filas.filter((f) => f.categoria === 'Pendiente' || f.categoria === 'Atrasada').reduce((suma, f) => suma + f.cantidad, 0);
    });

    const { conteo: facturasPendientes, cargando: cargandoFacturas } = useConteo(puedeVerFacturas, async () => (await reportesService.facturasPendientesDePago()).length);

    /* #291: "vehículos en taller" — conteo dedicado (sp_Reportes_VehiculosEnTaller), mismo
     * permiso que las demás tarjetas de órdenes. */
    const { conteo: vehiculosEnTaller, cargando: cargandoVehiculosEnTaller } = useConteo(puedeVerOrdenes, async () => (await reportesService.vehiculosEnTaller()).cantidad);

    /* #291: "ventas del día" — REP-08 con `desde=hasta=hoy`, en hora del taller (no UTC). */
    const { conteo: ventasHoy, cargando: cargandoVentasHoy } = useConteo(puedeVerVentas, async () => {
        const hoy = formatoFecha(new Date());
        const filas = await reportesService.ventasPorPeriodo(hoy, hoy);

        return filas.reduce((suma, f) => suma + f.total, 0);
    });

    /* #291: "ingresos del mes" — suma de REP-15 (servicios) + REP-16 (productos) del mes en curso. */
    const { conteo: ingresosMes, cargando: cargandoIngresosMes } = useConteo(puedeVerReportes, async () => {
        const hoy = new Date();
        const desde = formatoFecha(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
        const hasta = formatoFecha(hoy);

        const [servicios, productos] = await Promise.all([reportesService.ingresosPorServicios(desde, hasta), reportesService.ingresosPorVentaDeProductos(desde, hasta)]);

        const totalServicios = servicios.reduce((suma, f) => suma + f.totalIngresos, 0);
        const totalProductos = productos.reduce((suma, f) => suma + f.totalIngresos, 0);

        return totalServicios + totalProductos;
    });

    /* #291: "trabajos asignados" — órdenes donde el empleado de la sesión está asignado como
     * mecánico y todavía no llegaron a un estado terminal. */
    const { conteo: trabajosAsignados, cargando: cargandoTrabajosAsignados } = useConteo(puedeVerTrabajosAsignados, async () => {
        const filas = await ordenesService.listar({ empleadoId: empleadoId as number });

        return filas.filter((f) => !ESTADOS_TERMINALES.includes((f.estado ?? '').toLowerCase())).length;
    });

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

            {/* #291: los tres indicadores que quedaron pendientes del #127 — ver docs/DUDAS-289-292.md, sección #291. */}
            {puedeVerOrdenes && (
                <TarjetaIndicador
                    titulo="Vehículos en taller"
                    icono="pi pi-car text-blue-500"
                    severidad="var(--blue-100)"
                    conteo={vehiculosEnTaller}
                    cargando={cargandoVehiculosEnTaller}
                    ruta="/ordenes"
                />
            )}

            {puedeVerVentas && (
                <TarjetaIndicador
                    titulo="Ventas del día"
                    icono="pi pi-shopping-cart text-green-500"
                    severidad="var(--green-100)"
                    conteo={ventasHoy}
                    cargando={cargandoVentasHoy}
                    ruta="/ventas"
                />
            )}

            {puedeVerReportes && (
                <TarjetaIndicador
                    titulo="Ingresos del mes"
                    icono="pi pi-dollar text-green-500"
                    severidad="var(--green-100)"
                    conteo={ingresosMes}
                    cargando={cargandoIngresosMes}
                    ruta="/reportes"
                />
            )}

            {puedeVerTrabajosAsignados && (
                <TarjetaIndicador
                    titulo="Trabajos asignados"
                    icono="pi pi-cog text-orange-500"
                    severidad="var(--orange-100)"
                    conteo={trabajosAsignados}
                    cargando={cargandoTrabajosAsignados}
                    ruta="/ordenes"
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
