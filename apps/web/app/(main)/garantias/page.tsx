'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { Checkbox } from 'primereact/checkbox';
import { DataTable, DataTablePageEvent } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputTextarea } from 'primereact/inputtextarea';
import { Message } from 'primereact/message';
import { MultiSelect } from 'primereact/multiselect';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { CatalogosDeGarantias, Cliente, ContextoDeOrdenDeGarantia, FiltrosDeGarantias, Garantia, GarantiaListada, OrdenDeTrabajo, ReclamoDeGarantia, Venta } from '@/types';
import {
    AVISO_COBERTURA_POR_TIPO,
    AVISO_DOCUMENTO_OBLIGATORIO,
    CLAVE_REGISTRAR_GARANTIA,
    MENSAJE_CATALOGOS_FALLIDOS,
    MENSAJE_FALTA_DOCUMENTO,
    MENSAJE_FALTA_INICIO,
    MENSAJE_GARANTIA_FALLIDA,
    MENSAJE_GARANTIA_REGISTRADA,
    MENSAJE_SIN_COBERTURAS,
    MENSAJE_VENCIMIENTO_ANTERIOR,
    TITULO_GARANTIAS,
    TITULO_NUEVA_GARANTIA,
    avisoDePlazo,
    AVISO_AVISOS_APARTE,
    AVISO_ESTADO_CALCULADO,
    AVISO_VEHICULO_SOLO_EN_ORDENES,
    CLAVE_CONSULTAR_GARANTIAS,
    ETIQUETA_NOTIFICAR,
    ETIQUETA_SOLO_POR_VENCER,
    MENSAJE_AVISOS_FALLIDOS,
    MENSAJE_GARANTIAS_FALLIDAS,
    MENSAJE_SIN_GARANTIAS,
    MENSAJE_SIN_GARANTIAS_FILTRADAS,
    avisoDeGenerados,
    severidadDeVigencia,
    AVISO_NOTIFICA_A_RESOLUTORES,
    ETIQUETA_RECLAMAR,
    LARGO_DESCRIPCION_PROBLEMA,
    MENSAJE_GARANTIA_VENCIDA,
    MENSAJE_RECLAMO_FALLIDO,
    MENSAJE_RECLAMO_REGISTRADO,
    MENSAJE_SIN_DESCRIPCION,
    MENSAJE_SIN_RECLAMOS,
    TITULO_NUEVO_RECLAMO,
    TITULO_RECLAMOS,
    severidadDeEstadoReclamo,
    AVISO_ORDEN_SIN_COSTO,
    AVISO_SIN_ORDEN_DE_ORIGEN,
    AVISO_USUARIO_EN_BITACORA,
    CLAVE_RESOLVER_RECLAMO,
    ETIQUETA_RESOLVER,
    LARGO_RESOLUCION,
    MENSAJE_FALTA_RESULTADO,
    MENSAJE_RECLAMO_RESUELTO,
    MENSAJE_RESOLUCION_FALLIDA,
    MENSAJE_SIN_RESOLUCION,
    TITULO_RESOLVER
} from '../../../data/garantias';
import { MENSAJE_ERROR_INESPERADO } from '../../../data/errores';
import { ErrorDeNegocio, ErrorHttp, clientesService, garantiasService, ordenesService, ventasService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';
import { useSearchParams } from 'next/navigation';

function detalleDelFallo(excepcion: unknown, respaldo: string): string {
    if (excepcion instanceof ErrorHttp) {
        return excepcion.estado < 500 ? excepcion.message : respaldo;
    }

    return excepcion instanceof ErrorDeNegocio ? excepcion.message : respaldo;
}

/** `Date` -> día suelto. **Sin `toISOString()`**: en UTC−6 devolvería el día anterior. */
const enDia = (fecha: Date): string =>
    `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

/** Día suelto -> `Date` local, sin pasar por UTC por la misma razón. */
const deDia = (dia: string | null): Date | null => {
    if (!dia) {
        return null;
    }

    const [anio, mes, fecha] = dia.slice(0, 10).split('-').map(Number);

    return new Date(anio, mes - 1, fecha);
};

const enFecha = (dia: string | null): string => (dia ? (deDia(dia)?.toLocaleDateString('es-CR') ?? '—') : '—');

/**
 * Registro de garantías (#114).
 *
 * Dos cosas que el esquema decide por la pantalla:
 *
 * - **no hay «producto o servicio cubierto»**: la garantía es del documento —orden o venta— con uno o
 *   varios **tipos de cobertura**. El criterio 1 se cumple salvo por ese dato, y la pantalla lo dice;
 * - **las fechas son `date`**: se manejan como días sueltos, nunca como instantes. Convertirlas a UTC
 *   las corre un día, que es el defecto que ya apareció en el #97.
 *
 * El listado completo con sus filtros es el **#115**; acá se muestra lo registrado en la sesión.
 */
const GarantiasPage = () => {
    const toast = useRef<Toast>(null);
    const parametros = useSearchParams();
    const permisos = usePermisos('garantias');
    const puedeRegistrar = permisos.tiene(CLAVE_REGISTRAR_GARANTIA);
    const puedeConsultar = permisos.tiene(CLAVE_CONSULTAR_GARANTIAS);
    /* #117, criterio 3: sin la clave, ni acción ni API. */
    const puedeResolver = permisos.tiene(CLAVE_RESOLVER_RECLAMO);

    const [catalogos, setCatalogos] = useState<CatalogosDeGarantias | null>(null);
    const [ordenes, setOrdenes] = useState<OrdenDeTrabajo[]>([]);
    const [ventas, setVentas] = useState<Venta[]>([]);
    /* #115 — el listado, paginado y filtrado en el servidor. */
    const [garantias, setGarantias] = useState<GarantiaListada[]>([]);
    const [total, setTotal] = useState(0);
    const [diasUmbral, setDiasUmbral] = useState(30);
    const [cargando, setCargando] = useState(true);
    const [fallo, setFallo] = useState(false);
    const [notificando, setNotificando] = useState(false);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [filtroEstado, setFiltroEstado] = useState<number | null>(null);
    const [filtroCliente, setFiltroCliente] = useState<number | null>(null);
    const [filtroDesde, setFiltroDesde] = useState<Date | null>(null);
    const [filtroHasta, setFiltroHasta] = useState<Date | null>(null);
    const [soloPorVencer, setSoloPorVencer] = useState(false);
    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(25);

    /* #116 — el reclamo. */
    const [reclamoVisible, setReclamoVisible] = useState(false);
    const [garantiaDelReclamo, setGarantiaDelReclamo] = useState<GarantiaListada | null>(null);
    const [descripcionProblema, setDescripcionProblema] = useState('');
    const [confirmarVencida, setConfirmarVencida] = useState(false);
    const [errorReclamo, setErrorReclamo] = useState<string | null>(null);
    const [reclamando, setReclamando] = useState(false);
    const [reclamos, setReclamos] = useState<ReclamoDeGarantia[]>([]);
    const [reclamosVisibles, setReclamosVisibles] = useState(false);
    const [garantiaDeLosReclamos, setGarantiaDeLosReclamos] = useState<GarantiaListada | null>(null);

    /* #117 — la resolución. */
    const [resolverVisible, setResolverVisible] = useState(false);
    const [reclamoAResolver, setReclamoAResolver] = useState<ReclamoDeGarantia | null>(null);
    const [contextoDeOrden, setContextoDeOrden] = useState<ContextoDeOrdenDeGarantia | null>(null);
    const [estadosDeReclamo, setEstadosDeReclamo] = useState<{ id: number; nombre: string }[]>([]);
    const [resultado, setResultado] = useState<number | null>(null);
    const [textoResolucion, setTextoResolucion] = useState('');
    const [generarOrden, setGenerarOrden] = useState(false);
    const [errorResolucion, setErrorResolucion] = useState<string | null>(null);
    const [resolviendo, setResolviendo] = useState(false);

    const [dialogoVisible, setDialogoVisible] = useState(false);
    const [documento, setDocumento] = useState<'orden' | 'venta'>('orden');
    const [ordenTrabajoId, setOrdenTrabajoId] = useState<number | null>(null);
    const [ventaId, setVentaId] = useState<number | null>(null);
    const [fechaInicio, setFechaInicio] = useState<Date | null>(new Date());
    const [fechaVencimiento, setFechaVencimiento] = useState<Date | null>(null);
    const [coberturas, setCoberturas] = useState<number[]>([]);
    const [condiciones, setCondiciones] = useState('');
    const [observaciones, setObservaciones] = useState('');
    const [errores, setErrores] = useState<Record<string, string>>({});
    const [guardando, setGuardando] = useState(false);

    const filtros = useMemo<FiltrosDeGarantias>(
        () => ({
            estadoGarantiaId: filtroEstado ?? undefined,
            clienteId: filtroCliente ?? undefined,
            /* `date`: días sueltos, sin instante ni zona. */
            desde: filtroDesde ? enDia(filtroDesde) : undefined,
            hasta: filtroHasta ? enDia(filtroHasta) : undefined,
            soloPorVencer: soloPorVencer || undefined,
            pagina: Math.floor(primeraFila / tamanioPagina) + 1,
            tamanioPagina
        }),
        [filtroEstado, filtroCliente, filtroDesde, filtroHasta, soloPorVencer, primeraFila, tamanioPagina]
    );

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const pagina = await garantiasService.listar(filtros);

            setGarantias(pagina.garantias);
            setTotal(pagina.total);
            /* El umbral de «por vencer» lo define el procedimiento; acá sólo se muestra. */
            setDiasUmbral(pagina.diasUmbral);
            setFallo(false);
        } catch {
            setGarantias([]);
            setTotal(0);
            /* Criterio 5, literal exacto. */
            setFallo(true);
        } finally {
            setCargando(false);
        }
    }, [filtros]);

    useEffect(() => {
        if (!puedeConsultar) {
            setCargando(false);
            return;
        }

        void cargar();
    }, [cargar, puedeConsultar]);

    useEffect(() => {
        void (async () => {
            try {
                /* Los ids de cobertura y estado, **del servidor** (§11.5). */
                setCatalogos(await garantiasService.listarCatalogos());
                setEstadosDeReclamo(await garantiasService.listarEstadosDeReclamo());
            } catch {
                toast.current?.show({ severity: 'error', summary: MENSAJE_CATALOGOS_FALLIDOS, life: 5000 });
            }

            try {
                const [listaOrdenes, ventasPagina, listaClientes] = await Promise.all([
                    ordenesService.listar(),
                    ventasService.listar(),
                    clientesService.listar()
                ]);

                setOrdenes(listaOrdenes);
                setVentas(ventasPagina.ventas);
                setClientes(listaClientes);
            } catch {
                /* Los desplegables son una ayuda: sin ellos el formulario igual no se puede enviar. */
            }
        })();
    }, []);

    /* §2.d del #114: la entrega del #76 puede mandar acá con la orden ya elegida. */
    useEffect(() => {
        const desdeLaEntrega = parametros.get('ordenTrabajoId');

        if (desdeLaEntrega && puedeRegistrar) {
            setDocumento('orden');
            setOrdenTrabajoId(Number(desdeLaEntrega));
            setDialogoVisible(true);
        }
    }, [parametros, puedeRegistrar]);

    const opcionesDeCobertura = useMemo(() => catalogos?.coberturas ?? [], [catalogos]);

    const limpiar = () => {
        setDocumento('orden');
        setOrdenTrabajoId(null);
        setVentaId(null);
        setFechaInicio(new Date());
        setFechaVencimiento(null);
        setCoberturas([]);
        setCondiciones('');
        setObservaciones('');
        setErrores({});
    };

    const guardar = async () => {
        const nuevos: Record<string, string> = {};

        if (!fechaInicio) {
            nuevos.fechaInicio = MENSAJE_FALTA_INICIO;
        }

        if (documento === 'orden' ? !ordenTrabajoId : !ventaId) {
            nuevos.documento = MENSAJE_FALTA_DOCUMENTO;
        }

        if (coberturas.length === 0) {
            nuevos.coberturas = MENSAJE_SIN_COBERTURAS;
        }

        /* Criterio 3 anticipado. La validación de verdad está en el procedimiento, con el mismo literal. */
        if (fechaInicio && fechaVencimiento && fechaVencimiento < fechaInicio) {
            nuevos.fechaVencimiento = MENSAJE_VENCIMIENTO_ANTERIOR;
        }

        if (Object.keys(nuevos).length > 0) {
            setErrores(nuevos);
            return;
        }

        setGuardando(true);

        try {
            const garantia = await garantiasService.crear({
                /* Días sueltos: la columna es `date`. */
                fechaInicio: enDia(fechaInicio as Date),
                fechaVencimiento: fechaVencimiento ? enDia(fechaVencimiento) : undefined,
                ordenTrabajoId: documento === 'orden' ? (ordenTrabajoId as number) : undefined,
                ventaId: documento === 'venta' ? (ventaId as number) : undefined,
                condiciones: condiciones.trim() || undefined,
                observaciones: observaciones.trim() || undefined,
                coberturas
            });

            /* Criterio 5, literal exacto. */
            toast.current?.show({ severity: 'success', summary: MENSAJE_GARANTIA_REGISTRADA, life: 6000 });
            setDialogoVisible(false);
            limpiar();
            await cargar();
        } catch (excepcion) {
            /* Criterio 5, el otro literal. El detalle del servidor va abajo, sin reemplazarlo. */
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_GARANTIA_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 9000
            });
        } finally {
            setGuardando(false);
        }
    };

    const alFiltrar = (aplicar: () => void) => {
        aplicar();
        setPrimeraFila(0);
    };

    const hayFiltros = Boolean(filtroEstado || filtroCliente || filtroDesde || filtroHasta || soloPorVencer);

    /** #115, criterio 3 — los avisos, a pedido. **Nunca al abrir la pantalla** (§2.b). */
    const notificar = async () => {
        setNotificando(true);

        try {
            const { generadas } = await garantiasService.notificarProximasAVencer();

            toast.current?.show({ severity: 'success', summary: avisoDeGenerados(generadas), life: 6000 });
        } catch (excepcion) {
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_AVISOS_FALLIDOS,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 8000
            });
        } finally {
            setNotificando(false);
        }
    };

    const abrirReclamo = (garantia: GarantiaListada) => {
        setGarantiaDelReclamo(garantia);
        setDescripcionProblema('');
        /* La confirmación arranca apagada aunque la garantía esté vencida: el usuario tiene que marcarla. */
        setConfirmarVencida(false);
        setErrorReclamo(null);
        setReclamoVisible(true);
    };

    const verReclamos = async (garantia: GarantiaListada) => {
        setGarantiaDeLosReclamos(garantia);
        setReclamos([]);
        setReclamosVisibles(true);
        setReclamos(await garantiasService.listarReclamos(garantia.id).catch(() => []));
    };

    /**
     * #116 — registra el reclamo.
     *
     * **Criterio 5: si falla, el diálogo no se cierra y el texto sigue ahí.** Limpiar en el `finally` le
     * borraría al usuario un párrafo que acaba de escribir.
     */
    const registrarReclamo = async () => {
        if (!garantiaDelReclamo) {
            return;
        }

        if (!descripcionProblema.trim()) {
            setErrorReclamo(MENSAJE_SIN_DESCRIPCION);
            return;
        }

        setReclamando(true);

        try {
            await garantiasService.crearReclamo({
                garantiaId: garantiaDelReclamo.id,
                descripcionProblema: descripcionProblema.trim(),
                confirmadoVencida: confirmarVencida || undefined
            });

            toast.current?.show({ severity: 'success', summary: MENSAJE_RECLAMO_REGISTRADO, life: 6000 });
            setReclamoVisible(false);
            setDescripcionProblema('');
        } catch (excepcion) {
            const detalle = detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO);

            /*
             * Criterio 2 — el servidor devuelve **el mismo literal**. La pantalla lo muestra junto a la
             * casilla de confirmación en vez de tratarlo como un error más.
             */
            setErrorReclamo(detalle === MENSAJE_GARANTIA_VENCIDA ? MENSAJE_GARANTIA_VENCIDA : detalle);
            toast.current?.show({ severity: 'error', summary: MENSAJE_RECLAMO_FALLIDO, detail: detalle, life: 8000 });
        } finally {
            setReclamando(false);
        }
    };

    const abrirResolucion = async (reclamo: ReclamoDeGarantia) => {
        setReclamoAResolver(reclamo);
        setResultado(null);
        setTextoResolucion('');
        setGenerarOrden(false);
        setErrorResolucion(null);
        setContextoDeOrden(null);
        setResolverVisible(true);

        /* Si se puede generar la orden y con qué, **lo dice el servidor** (§2.b). */
        setContextoDeOrden(await garantiasService.obtenerContextoDeOrden(reclamo.id).catch(() => null));
    };

    /**
     * #117 — resuelve el reclamo.
     *
     * **Criterio 5: si falla, el estado original queda intacto** —lo garantiza el `ROLLBACK`— y el
     * diálogo conserva lo escrito.
     */
    const resolver = async () => {
        if (!reclamoAResolver) {
            return;
        }

        if (!resultado) {
            setErrorResolucion(MENSAJE_FALTA_RESULTADO);
            return;
        }

        if (!textoResolucion.trim()) {
            setErrorResolucion(MENSAJE_SIN_RESOLUCION);
            return;
        }

        setResolviendo(true);

        try {
            const resuelto = await garantiasService.resolverReclamo(reclamoAResolver.id, {
                estadoReclamoGarantiaId: resultado,
                resolucion: textoResolucion.trim(),
                generarOrden: generarOrden || undefined
            });

            /* Criterio 4, literal exacto. */
            toast.current?.show({
                severity: 'success',
                summary: MENSAJE_RECLAMO_RESUELTO,
                detail: resuelto.ordenGenerada ? `Orden de garantía ${resuelto.ordenGenerada}` : undefined,
                life: 7000
            });

            /* Se resolvió pero la orden no salió: **se dice**. */
            if (resuelto.avisoDeOrden) {
                toast.current?.show({ severity: 'warn', summary: resuelto.avisoDeOrden, life: 10000 });
            }

            setResolverVisible(false);

            if (garantiaDeLosReclamos) {
                setReclamos(await garantiasService.listarReclamos(garantiaDeLosReclamos.id).catch(() => []));
            }
        } catch (excepcion) {
            /* Criterio 5, literal exacto. El detalle del servidor va abajo. */
            setErrorResolucion(detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO));
            toast.current?.show({
                severity: 'error',
                summary: MENSAJE_RESOLUCION_FALLIDA,
                detail: detalleDelFallo(excepcion, MENSAJE_ERROR_INESPERADO),
                life: 9000
            });
        } finally {
            setResolviendo(false);
        }
    };

    const cabecera = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                <h5 className="m-0">{TITULO_GARANTIAS}</h5>
                <div className="flex gap-2">
                    {puedeRegistrar && (
                        <Button label={ETIQUETA_NOTIFICAR} icon="pi pi-bell" outlined onClick={() => void notificar()} loading={notificando} />
                    )}
                    {puedeRegistrar && (
                        <Button
                            label="Nueva garantía"
                            icon="pi pi-plus"
                            onClick={() => {
                                limpiar();
                                setDialogoVisible(true);
                            }}
                        />
                    )}
                </div>
            </div>

            {/* Criterio 2 — los filtros van al procedimiento, no al navegador. */}
            <div className="formgrid grid">
                <div className="field col-12 md:col-3 mb-0">
                    <label htmlFor="filtroEstadoGarantia" className="text-sm">
                        Estado guardado
                    </label>
                    <Dropdown
                        inputId="filtroEstadoGarantia"
                        value={filtroEstado}
                        options={catalogos?.estados ?? []}
                        optionLabel="nombre"
                        optionValue="id"
                        showClear
                        placeholder="Todos"
                        onChange={(evento) => alFiltrar(() => setFiltroEstado(evento.value ?? null))}
                        className="w-full"
                    />
                </div>

                <div className="field col-12 md:col-3 mb-0">
                    <label htmlFor="filtroClienteGarantia" className="text-sm">
                        Cliente
                    </label>
                    <Dropdown
                        inputId="filtroClienteGarantia"
                        value={filtroCliente}
                        options={clientes}
                        optionLabel="nombre"
                        optionValue="id"
                        filter
                        showClear
                        placeholder="Todos"
                        onChange={(evento) => alFiltrar(() => setFiltroCliente(evento.value ?? null))}
                        className="w-full"
                    />
                </div>

                <div className="field col-6 md:col-2 mb-0">
                    <label htmlFor="filtroDesdeGarantia" className="text-sm">
                        Vence desde
                    </label>
                    <Calendar
                        inputId="filtroDesdeGarantia"
                        value={filtroDesde}
                        onChange={(evento) => alFiltrar(() => setFiltroDesde((evento.value as Date) ?? null))}
                        dateFormat="dd/mm/yy"
                        showButtonBar
                        className="w-full"
                    />
                </div>

                <div className="field col-6 md:col-2 mb-0">
                    <label htmlFor="filtroHastaGarantia" className="text-sm">
                        Vence hasta
                    </label>
                    <Calendar
                        inputId="filtroHastaGarantia"
                        value={filtroHasta}
                        onChange={(evento) => alFiltrar(() => setFiltroHasta((evento.value as Date) ?? null))}
                        dateFormat="dd/mm/yy"
                        showButtonBar
                        className="w-full"
                    />
                </div>

                <div className="field col-12 md:col-2 mb-0 flex align-items-end gap-2">
                    <Checkbox
                        inputId="filtroPorVencer"
                        checked={soloPorVencer}
                        onChange={(evento) => alFiltrar(() => setSoloPorVencer(Boolean(evento.checked)))}
                    />
                    <label htmlFor="filtroPorVencer" className="text-sm mb-0">
                        {ETIQUETA_SOLO_POR_VENCER} ({diasUmbral} d)
                    </label>
                </div>
            </div>
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />

            <div className="col-12">
                <div className="card">
                    {/* Criterio 5 — el aviso se queda y ofrece reintentar. */}
                    {fallo && (
                        <Message
                            severity="error"
                            className="w-full justify-content-start mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center gap-3">
                                    <span>{MENSAJE_GARANTIAS_FALLIDAS}</span>
                                    <Button label="Reintentar" icon="pi pi-refresh" size="small" outlined onClick={() => void cargar()} loading={cargando} />
                                </div>
                            }
                        />
                    )}

                    <DataTable
                        value={garantias}
                        loading={cargando}
                        dataKey="id"
                        header={cabecera}
                        emptyMessage={hayFiltros ? MENSAJE_SIN_GARANTIAS_FILTRADAS : MENSAJE_SIN_GARANTIAS}
                        lazy
                        paginator
                        first={primeraFila}
                        rows={tamanioPagina}
                        totalRecords={total}
                        onPage={(evento: DataTablePageEvent) => {
                            setPrimeraFila(evento.first);
                            setTamanioPagina(evento.rows);
                        }}
                        rowsPerPageOptions={[25, 50, 100]}
                        /* Criterio 4 — la vencida se diferencia por la fila entera, no sólo por un `Tag`. */
                        rowClassName={(fila: GarantiaListada) => (fila.vigencia === 'Vencida' ? 'surface-100 text-500' : '')}
                        responsiveLayout="scroll"
                    >
                        {/* Criterio 1 — las siete columnas. */}
                        <Column header="Cliente" body={(fila: GarantiaListada) => fila.cliente ?? '—'} style={{ minWidth: '13rem' }} />
                        {/* Vacío en las garantías de venta: no hay vehículo, y eso es correcto. */}
                        <Column header="Vehículo" body={(fila: GarantiaListada) => fila.vehiculo ?? '—'} style={{ minWidth: '8rem' }} />
                        <Column header="Documento" body={(fila: GarantiaListada) => fila.documento ?? '—'} style={{ minWidth: '11rem' }} />
                        <Column header="Cobertura" body={(fila: GarantiaListada) => fila.coberturas ?? '—'} style={{ minWidth: '15rem' }} />
                        <Column header="Inicio" body={(fila: GarantiaListada) => enFecha(fila.fechaInicio)} style={{ minWidth: '8rem' }} />
                        <Column header="Vencimiento" body={(fila: GarantiaListada) => enFecha(fila.fechaVencimiento)} style={{ minWidth: '8rem' }} />
                        <Column
                            header="Estado"
                            style={{ minWidth: '14rem' }}
                            body={(fila: GarantiaListada) => (
                                <div className="flex flex-column gap-1">
                                    <div className="flex align-items-center gap-2">
                                        <Tag severity={severidadDeVigencia(fila.vigencia)} value={fila.vigencia} />
                                        {fila.vigencia === 'Por vencer' && <span className="text-sm text-orange-600">faltan {fila.diasParaVencer} d</span>}
                                    </div>
                                    {/* El estado guardado envejece: cuando difiere, se muestran los dos. */}
                                    {fila.estadoDesactualizado && <small className="text-500">guardado: {fila.estadoGuardado ?? '—'}</small>}
                                </div>
                            )}
                        />
                        <Column
                            header="Acciones"
                            style={{ minWidth: '10rem' }}
                            body={(fila: GarantiaListada) => (
                                <div className="flex gap-2">
                                    <Button icon="pi pi-list" rounded outlined severity="secondary" onClick={() => void verReclamos(fila)} tooltip={TITULO_RECLAMOS} />
                                    {/* #116 — reclamar. **También sobre una garantía vencida**: se advierte, no se bloquea. */}
                                    {puedeRegistrar && (
                                        <Button icon="pi pi-exclamation-circle" rounded outlined onClick={() => abrirReclamo(fila)} tooltip={ETIQUETA_RECLAMAR} />
                                    )}
                                </div>
                            )}
                        />
                    </DataTable>

                    <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_COBERTURA_POR_TIPO} />
                    <Message severity="info" className="w-full mt-2 justify-content-start" text={AVISO_VEHICULO_SOLO_EN_ORDENES} />
                    <Message severity="info" className="w-full mt-2 justify-content-start" text={AVISO_ESTADO_CALCULADO} />
                    <Message severity="info" className="w-full mt-2 justify-content-start" text={AVISO_AVISOS_APARTE} />
                </div>
            </div>

            <Dialogo
                visible={dialogoVisible}
                onHide={() => setDialogoVisible(false)}
                guardando={guardando}
                onGuardar={() => void guardar()}
            >
                <div className="formgrid grid">
                    <div className="col-12">
                        <Message severity="info" className="w-full justify-content-start" text={AVISO_DOCUMENTO_OBLIGATORIO} />
                    </div>

                    <div className="field col-12 md:col-3">
                        <label htmlFor="tipoDocumentoGarantia">Cubre</label>
                        <Dropdown
                            inputId="tipoDocumentoGarantia"
                            value={documento}
                            options={[
                                { label: 'Orden de trabajo', value: 'orden' },
                                { label: 'Venta', value: 'venta' }
                            ]}
                            onChange={(evento) => {
                                setDocumento(evento.value);
                                setOrdenTrabajoId(null);
                                setVentaId(null);
                                setErrores({});
                            }}
                            className="w-full"
                        />
                    </div>

                    <div className="field col-12 md:col-9">
                        <label htmlFor="documentoGarantia">
                            {documento === 'orden' ? 'Orden de trabajo' : 'Venta'} <span className="text-red-500">*</span>
                        </label>
                        {documento === 'orden' ? (
                            <Dropdown
                                inputId="documentoGarantia"
                                value={ordenTrabajoId}
                                options={ordenes}
                                optionLabel="codigo"
                                optionValue="id"
                                filter
                                placeholder="Elegí la orden"
                                onChange={(evento) => setOrdenTrabajoId(evento.value ?? null)}
                                className={`w-full ${errores.documento ? 'p-invalid' : ''}`}
                            />
                        ) : (
                            <Dropdown
                                inputId="documentoGarantia"
                                value={ventaId}
                                options={ventas}
                                optionLabel="codigo"
                                optionValue="id"
                                filter
                                placeholder="Elegí la venta"
                                onChange={(evento) => setVentaId(evento.value ?? null)}
                                className={`w-full ${errores.documento ? 'p-invalid' : ''}`}
                            />
                        )}
                        {errores.documento && <small className="p-error">{errores.documento}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="inicioGarantia">
                            Fecha de inicio <span className="text-red-500">*</span>
                        </label>
                        <Calendar
                            inputId="inicioGarantia"
                            value={fechaInicio}
                            onChange={(evento) => setFechaInicio((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            className={`w-full ${errores.fechaInicio ? 'p-invalid' : ''}`}
                        />
                        {errores.fechaInicio && <small className="p-error">{errores.fechaInicio}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="vencimientoGarantia">Fecha de vencimiento</label>
                        <Calendar
                            inputId="vencimientoGarantia"
                            value={fechaVencimiento}
                            onChange={(evento) => setFechaVencimiento((evento.value as Date) ?? null)}
                            dateFormat="dd/mm/yy"
                            showButtonBar
                            className={`w-full ${errores.fechaVencimiento ? 'p-invalid' : ''}`}
                        />
                        {errores.fechaVencimiento && <small className="p-error">{errores.fechaVencimiento}</small>}
                    </div>

                    <div className="field col-12 md:col-4">
                        <label htmlFor="coberturasGarantia">
                            Tipos de cobertura <span className="text-red-500">*</span>
                        </label>
                        {/* Criterio 2 — varios a la vez. Los ids vienen del servidor. */}
                        <MultiSelect
                            inputId="coberturasGarantia"
                            value={coberturas}
                            options={opcionesDeCobertura}
                            optionLabel="nombre"
                            optionValue="id"
                            display="chip"
                            placeholder="Elegí las coberturas"
                            onChange={(evento) => setCoberturas(evento.value ?? [])}
                            className={`w-full ${errores.coberturas ? 'p-invalid' : ''}`}
                        />
                        {errores.coberturas && <small className="p-error">{errores.coberturas}</small>}
                    </div>

                    <div className="col-12">
                        {/* Criterio 4 — lo que va a pasar si el vencimiento queda vacío. */}
                        <Message severity="info" className="w-full justify-content-start" text={avisoDePlazo(catalogos?.plazoGarantiasDefault ?? null)} />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="condicionesGarantia">Condiciones</label>
                        <InputTextarea
                            id="condicionesGarantia"
                            value={condiciones}
                            onChange={(evento) => setCondiciones(evento.target.value)}
                            rows={2}
                            maxLength={500}
                            className="w-full"
                            autoResize
                        />
                    </div>

                    <div className="field col-12">
                        <label htmlFor="observacionesGarantia">Observaciones</label>
                        <InputTextarea
                            id="observacionesGarantia"
                            value={observaciones}
                            onChange={(evento) => setObservaciones(evento.target.value)}
                            rows={2}
                            maxLength={500}
                            className="w-full"
                            autoResize
                        />
                        <small className="text-500">{AVISO_COBERTURA_POR_TIPO}</small>
                    </div>
                </div>
            </Dialogo>
            {/* ---- #116: el reclamo ---- */}
            <Dialog
                header={TITULO_NUEVO_RECLAMO}
                visible={reclamoVisible}
                style={{ width: '40rem' }}
                modal
                /* `confirmDialog` no puede hospedar un campo obligatorio (§11.4): va un `Dialog` propio. */
                onHide={() => setReclamoVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setReclamoVisible(false)} disabled={reclamando} />
                        <Button label="Registrar reclamo" icon="pi pi-check" onClick={() => void registrarReclamo()} loading={reclamando} />
                    </>
                }
            >
                {garantiaDelReclamo && (
                    <div className="grid formgrid">
                        <div className="col-12">
                            <div className="surface-100 border-round p-3 flex flex-wrap justify-content-between gap-2">
                                <span className="font-bold">{garantiaDelReclamo.documento ?? '—'}</span>
                                <span>{garantiaDelReclamo.cliente ?? '—'}</span>
                                <Tag severity={severidadDeVigencia(garantiaDelReclamo.vigencia)} value={garantiaDelReclamo.vigencia} />
                            </div>
                        </div>

                        {/* Criterio 2 — la advertencia, con la confirmación al lado. No bloquea. */}
                        {garantiaDelReclamo.vigencia === 'Vencida' && (
                            <div className="col-12">
                                <Message
                                    severity="warn"
                                    className="w-full justify-content-start"
                                    content={
                                        <div className="flex flex-column gap-2">
                                            <span>{MENSAJE_GARANTIA_VENCIDA}</span>
                                            <div className="flex align-items-center gap-2">
                                                <Checkbox
                                                    inputId="confirmarVencida"
                                                    checked={confirmarVencida}
                                                    onChange={(evento) => {
                                                        setConfirmarVencida(Boolean(evento.checked));
                                                        setErrorReclamo(null);
                                                    }}
                                                />
                                                <label htmlFor="confirmarVencida" className="mb-0">
                                                    Registrarlo de todos modos
                                                </label>
                                            </div>
                                        </div>
                                    }
                                />
                            </div>
                        )}

                        <div className="field col-12">
                            <label htmlFor="descripcionProblema">
                                Problema reportado <span className="text-red-500">*</span>
                            </label>
                            <InputTextarea
                                id="descripcionProblema"
                                value={descripcionProblema}
                                onChange={(evento) => {
                                    setDescripcionProblema(evento.target.value);
                                    setErrorReclamo(null);
                                }}
                                rows={4}
                                /* El largo real de la columna: el aviso llega mientras se escribe, no al enviar. */
                                maxLength={LARGO_DESCRIPCION_PROBLEMA}
                                className={`w-full ${errorReclamo ? 'p-invalid' : ''}`}
                                autoResize
                            />
                            <small className="text-500">
                                {descripcionProblema.length}/{LARGO_DESCRIPCION_PROBLEMA}
                            </small>
                            {errorReclamo && <div className="p-error mt-1">{errorReclamo}</div>}
                        </div>

                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start" text={AVISO_NOTIFICA_A_RESOLUTORES} />
                        </div>
                    </div>
                )}
            </Dialog>

            {/* ---- Los reclamos de una garantía ---- */}
            <Dialog
                header={`${TITULO_RECLAMOS} · ${garantiaDeLosReclamos?.documento ?? ''}`}
                visible={reclamosVisibles}
                style={{ width: '52rem' }}
                modal
                onHide={() => setReclamosVisibles(false)}
            >
                <DataTable value={reclamos} dataKey="id" emptyMessage={MENSAJE_SIN_RECLAMOS} responsiveLayout="scroll">
                    {/* `datetime2`: **sí** es un instante, al revés que las fechas de la garantía. */}
                    <Column header="Fecha" body={(fila: ReclamoDeGarantia) => (fila.fechaReclamo ? new Date(fila.fechaReclamo).toLocaleString('es-CR') : '—')} />
                    <Column header="Problema" body={(fila: ReclamoDeGarantia) => fila.descripcionProblema ?? '—'} />
                    <Column header="Registró" body={(fila: ReclamoDeGarantia) => fila.registro ?? '—'} />
                    <Column header="Estado" body={(fila: ReclamoDeGarantia) => <Tag severity={severidadDeEstadoReclamo(fila.estado)} value={fila.estado ?? '—'} />} />
                    <Column header="Resolución" body={(fila: ReclamoDeGarantia) => fila.resolucion ?? '—'} />
                    {/* #117, criterio 3 — **sin la clave, sin acción**. La API rechaza igual. */}
                    <Column
                        header=""
                        body={(fila: ReclamoDeGarantia) =>
                            puedeResolver && fila.estado === 'Pendiente' ? (
                                <Button label={ETIQUETA_RESOLVER} icon="pi pi-check" size="small" outlined onClick={() => void abrirResolucion(fila)} />
                            ) : null
                        }
                    />
                </DataTable>
                <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_USUARIO_EN_BITACORA} />
            </Dialog>

            {/* ---- #117: la resolución ---- */}
            <Dialog
                header={TITULO_RESOLVER}
                visible={resolverVisible}
                style={{ width: '42rem' }}
                modal
                onHide={() => setResolverVisible(false)}
                footer={
                    <>
                        <Button label="Cancelar" icon="pi pi-times" text onClick={() => setResolverVisible(false)} disabled={resolviendo} />
                        <Button label="Resolver" icon="pi pi-check" onClick={() => void resolver()} loading={resolviendo} />
                    </>
                }
            >
                {reclamoAResolver && (
                    <div className="grid formgrid">
                        <div className="col-12">
                            <div className="surface-100 border-round p-3">{reclamoAResolver.descripcionProblema ?? '—'}</div>
                        </div>

                        <div className="field col-12 md:col-5">
                            <label htmlFor="resultadoReclamo">
                                Resultado <span className="text-red-500">*</span>
                            </label>
                            {/* El resultado **es** el estado: no hay columna propia (§2.a). */}
                            <Dropdown
                                inputId="resultadoReclamo"
                                value={resultado}
                                options={estadosDeReclamo.filter((estado) => estado.nombre !== 'Pendiente')}
                                optionLabel="nombre"
                                optionValue="id"
                                placeholder="Procede o no procede"
                                onChange={(evento) => {
                                    setResultado(evento.value ?? null);
                                    setErrorResolucion(null);
                                }}
                                className="w-full"
                            />
                        </div>

                        <div className="field col-12">
                            <label htmlFor="textoResolucion">
                                Resolución <span className="text-red-500">*</span>
                            </label>
                            <InputTextarea
                                id="textoResolucion"
                                value={textoResolucion}
                                onChange={(evento) => {
                                    setTextoResolucion(evento.target.value);
                                    setErrorResolucion(null);
                                }}
                                rows={4}
                                maxLength={LARGO_RESOLUCION}
                                className={`w-full ${errorResolucion ? 'p-invalid' : ''}`}
                                autoResize
                            />
                            <small className="text-500">
                                {textoResolucion.length}/{LARGO_RESOLUCION}
                            </small>
                            {errorResolucion && <div className="p-error mt-1">{errorResolucion}</div>}
                        </div>

                        {/* Criterio 2 — la orden de garantía, sólo si la garantía cuelga de una orden. */}
                        <div className="col-12">
                            {contextoDeOrden?.puedeGenerarOrden ? (
                                <>
                                    <div className="flex align-items-center gap-2 mb-2">
                                        <Checkbox inputId="generarOrden" checked={generarOrden} onChange={(evento) => setGenerarOrden(Boolean(evento.checked))} />
                                        <label htmlFor="generarOrden" className="mb-0">
                                            Generar orden de garantía para {contextoDeOrden.vehiculo ?? 'el vehículo'} (sin costo)
                                        </label>
                                    </div>
                                    <Message severity="info" className="w-full justify-content-start" text={AVISO_ORDEN_SIN_COSTO} />
                                </>
                            ) : (
                                <Message severity="info" className="w-full justify-content-start" text={AVISO_SIN_ORDEN_DE_ORIGEN} />
                            )}
                        </div>

                        <div className="col-12">
                            <Message severity="info" className="w-full justify-content-start mt-2" text={AVISO_USUARIO_EN_BITACORA} />
                        </div>
                    </div>
                )}
            </Dialog>
        </div>
    );
};

/** El diálogo, aparte para no repetir el pie tres veces cuando lleguen el #116 y el #117. */
const Dialogo = ({
    visible,
    onHide,
    guardando,
    onGuardar,
    children
}: {
    visible: boolean;
    onHide: () => void;
    guardando: boolean;
    onGuardar: () => void;
    children: React.ReactNode;
}) => {
    return (
        <Dialog
            header={TITULO_NUEVA_GARANTIA}
            visible={visible}
            style={{ width: '52rem' }}
            modal
            onHide={onHide}
            footer={
                <>
                    <Button label="Cancelar" icon="pi pi-times" text onClick={onHide} disabled={guardando} />
                    <Button label="Registrar" icon="pi pi-check" onClick={onGuardar} loading={guardando} />
                </>
            }
        >
            {children}
        </Dialog>
    );
};

export default GarantiasPage;
