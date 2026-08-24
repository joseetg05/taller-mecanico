'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable, DataTablePageEvent } from 'primereact/datatable';
import { Dropdown } from 'primereact/dropdown';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { ArqueoPorForma, CajeroConPagos, Cliente, FiltrosDePagos, FormaDePago, PagoListado } from '@/types';
import {
    AVISO_ARQUEO_DEL_RANGO,
    AVISO_COMBINADO_EN_LISTA,
    CLAVE_CONSULTAR_PAGOS,
    MENSAJE_PAGOS_FALLIDOS,
    MENSAJE_SIN_PAGOS_FILTRADOS,
    MENSAJE_SIN_PAGOS_REGISTRADOS,
    TITULO_ARQUEO,
    TITULO_PAGOS
} from '../../../data/pagos';
import { clientesService, pagosService } from '../../../services';
import { usePermisos } from '../../../hooks/usePermisos';

const enMoneda = (valor: number): string => valor.toLocaleString('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 2 });
const enFechaHora = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('es-CR') : '—');

/** `Date` -> día del taller (`YYYY-MM-DD`). El procedimiento traduce el límite a UTC. */
const enDiaDelTaller = (fecha: Date): string =>
    `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

/**
 * Consulta de pagos (#113): la pantalla de arqueo de caja.
 *
 * Dos cosas que definen el tiquete:
 *
 * - **el arqueo del criterio 3 lo calcula el servidor** sobre todo el rango filtrado. Sumarlo acá,
 *   sobre la página que el navegador tiene a mano, daría un arqueo que no cuadra y nadie lo notaría
 *   hasta contar la caja;
 * - **un pago combinado son varias líneas** (#111 §2.a): `PagosFacturas` guarda una forma por fila y no
 *   tiene columna que las agrupe. No son duplicados, y la pantalla lo dice.
 */
const PagosPage = () => {
    const toast = useRef<Toast>(null);
    const permisos = usePermisos('pagos');
    const puedeConsultar = permisos.tiene(CLAVE_CONSULTAR_PAGOS);

    const [pagos, setPagos] = useState<PagoListado[]>([]);
    const [resumen, setResumen] = useState<ArqueoPorForma[]>([]);
    const [total, setTotal] = useState(0);
    const [cargando, setCargando] = useState(true);
    const [fallo, setFallo] = useState(false);

    const [formasDePago, setFormasDePago] = useState<FormaDePago[]>([]);
    const [cajeros, setCajeros] = useState<CajeroConPagos[]>([]);
    const [clientes, setClientes] = useState<Cliente[]>([]);

    const [filtroForma, setFiltroForma] = useState<number | null>(null);
    const [filtroCajero, setFiltroCajero] = useState<number | null>(null);
    const [filtroCliente, setFiltroCliente] = useState<number | null>(null);
    const [filtroDesde, setFiltroDesde] = useState<Date | null>(null);
    const [filtroHasta, setFiltroHasta] = useState<Date | null>(null);

    const [primeraFila, setPrimeraFila] = useState(0);
    const [tamanioPagina, setTamanioPagina] = useState(25);

    const filtros = useMemo<FiltrosDePagos>(
        () => ({
            formaPagoId: filtroForma ?? undefined,
            usuarioId: filtroCajero ?? undefined,
            clienteId: filtroCliente ?? undefined,
            /* Día del taller, no instante: el arqueo del día no se corre seis horas (§2.b). */
            desde: filtroDesde ? enDiaDelTaller(filtroDesde) : undefined,
            hasta: filtroHasta ? enDiaDelTaller(filtroHasta) : undefined,
            pagina: Math.floor(primeraFila / tamanioPagina) + 1,
            tamanioPagina
        }),
        [filtroForma, filtroCajero, filtroCliente, filtroDesde, filtroHasta, primeraFila, tamanioPagina]
    );

    const cargar = useCallback(async () => {
        setCargando(true);

        try {
            const pagina = await pagosService.listar(filtros);

            setPagos(pagina.pagos);
            setResumen(pagina.resumen);
            setTotal(pagina.total);
            setFallo(false);
        } catch {
            setPagos([]);
            setResumen([]);
            setTotal(0);
            /* Criterio 5, literal exacto. */
            setFallo(true);
            toast.current?.show({ severity: 'error', summary: MENSAJE_PAGOS_FALLIDOS, life: 5000 });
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
        if (!puedeConsultar) {
            return;
        }

        void (async () => {
            try {
                /* Los ids —forma de pago, cajero, cliente— **del servidor** (§11.5). */
                const [listaFormas, listaCajeros, listaClientes] = await Promise.all([
                    pagosService.listarFormasDePago(),
                    pagosService.listarCajeros(),
                    clientesService.listar()
                ]);

                setFormasDePago(listaFormas);
                setCajeros(listaCajeros);
                setClientes(listaClientes);
            } catch {
                /* Los filtros son una ayuda: si no cargan, la lista sigue sirviendo. */
            }
        })();
    }, [puedeConsultar]);

    const alFiltrar = (aplicar: () => void) => {
        aplicar();
        setPrimeraFila(0);
    };

    const hayFiltros = Boolean(filtroForma || filtroCajero || filtroCliente || filtroDesde || filtroHasta);

    const limpiarFiltros = () =>
        alFiltrar(() => {
            setFiltroForma(null);
            setFiltroCajero(null);
            setFiltroCliente(null);
            setFiltroDesde(null);
            setFiltroHasta(null);
        });

    /* Del resumen que ya viene calculado; no vuelve a sumar los pagos de la página. */
    const totalArqueado = useMemo(() => resumen.reduce((suma, fila) => suma + fila.monto, 0), [resumen]);

    /* Criterio 4 — sin la clave no hay pantalla. La API rechaza igual, que es la otra mitad. */
    if (!puedeConsultar) {
        return (
            <div className="grid">
                <div className="col-12">
                    <div className="card">
                        <Message severity="warn" className="w-full justify-content-start" text="Tu usuario no tiene permiso para consultar pagos." />
                    </div>
                </div>
            </div>
        );
    }

    const cabecera = (
        <div className="flex flex-column gap-3">
            <div className="flex flex-wrap align-items-center justify-content-between gap-2">
                <h5 className="m-0">{TITULO_PAGOS}</h5>
                <Button icon="pi pi-refresh" rounded outlined onClick={() => void cargar()} loading={cargando} tooltip="Actualizar" />
            </div>

            {/* Criterio 2 — todos los filtros viajan al procedimiento. */}
            <div className="formgrid grid">
                <div className="field col-12 md:col-3 mb-0">
                    <label htmlFor="filtroFormaPago" className="text-sm">
                        Forma de pago
                    </label>
                    <Dropdown
                        inputId="filtroFormaPago"
                        value={filtroForma}
                        options={formasDePago}
                        optionLabel="nombre"
                        optionValue="formaPagoId"
                        showClear
                        placeholder="Todas"
                        onChange={(evento) => alFiltrar(() => setFiltroForma(evento.value ?? null))}
                        className="w-full"
                    />
                </div>

                <div className="field col-12 md:col-3 mb-0">
                    <label htmlFor="filtroCajero" className="text-sm">
                        Recibido por
                    </label>
                    <Dropdown
                        inputId="filtroCajero"
                        value={filtroCajero}
                        options={cajeros}
                        optionLabel="nombre"
                        optionValue="usuarioId"
                        showClear
                        placeholder="Todos"
                        onChange={(evento) => alFiltrar(() => setFiltroCajero(evento.value ?? null))}
                        className="w-full"
                    />
                </div>

                <div className="field col-12 md:col-2 mb-0">
                    <label htmlFor="filtroClientePago" className="text-sm">
                        Cliente
                    </label>
                    <Dropdown
                        inputId="filtroClientePago"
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
                    <label htmlFor="filtroDesdePago" className="text-sm">
                        Desde
                    </label>
                    <Calendar
                        inputId="filtroDesdePago"
                        value={filtroDesde}
                        onChange={(evento) => alFiltrar(() => setFiltroDesde((evento.value as Date) ?? null))}
                        dateFormat="dd/mm/yy"
                        showButtonBar
                        className="w-full"
                    />
                </div>

                <div className="field col-6 md:col-2 mb-0">
                    <label htmlFor="filtroHastaPago" className="text-sm">
                        Hasta
                    </label>
                    <Calendar
                        inputId="filtroHastaPago"
                        value={filtroHasta}
                        onChange={(evento) => alFiltrar(() => setFiltroHasta((evento.value as Date) ?? null))}
                        dateFormat="dd/mm/yy"
                        showButtonBar
                        className="w-full"
                    />
                </div>
            </div>

            {hayFiltros && (
                <div>
                    <Button label="Limpiar filtros" icon="pi pi-filter-slash" text size="small" onClick={limpiarFiltros} />
                </div>
            )}
        </div>
    );

    return (
        <div className="grid">
            <Toast ref={toast} />

            <div className="col-12">
                <div className="card">
                    {/* Criterio 5 — el aviso se queda en la pantalla y ofrece reintentar. */}
                    {fallo && (
                        <Message
                            severity="error"
                            className="w-full justify-content-start mb-3"
                            content={
                                <div className="flex flex-wrap align-items-center gap-3">
                                    <span>{MENSAJE_PAGOS_FALLIDOS}</span>
                                    <Button label="Reintentar" icon="pi pi-refresh" size="small" outlined onClick={() => void cargar()} loading={cargando} />
                                </div>
                            }
                        />
                    )}

                    <DataTable
                        value={pagos}
                        loading={cargando}
                        dataKey="id"
                        header={cabecera}
                        emptyMessage={hayFiltros ? MENSAJE_SIN_PAGOS_FILTRADOS : MENSAJE_SIN_PAGOS_REGISTRADOS}
                        /* Paginación del servidor: pagos es de las tablas que más crecen. */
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
                        responsiveLayout="scroll"
                    >
                        {/* Criterio 1 — las siete columnas. */}
                        <Column header="Fecha" body={(fila: PagoListado) => enFechaHora(fila.fechaHora)} style={{ minWidth: '12rem' }} />
                        <Column field="factura" header="Factura" sortable style={{ minWidth: '10rem' }} />
                        <Column header="Cliente" body={(fila: PagoListado) => fila.cliente ?? '—'} style={{ minWidth: '13rem' }} />
                        <Column header="Monto" body={(fila: PagoListado) => <strong>{enMoneda(fila.monto)}</strong>} style={{ minWidth: '9rem' }} />
                        {/* Una forma desactivada no hace desaparecer el pago: en SQL es `LEFT JOIN`. */}
                        <Column header="Forma de pago" body={(fila: PagoListado) => fila.formaPago ?? '—'} style={{ minWidth: '10rem' }} />
                        {/* `NumeroReferencia` es nullable: en blanco, no «null». */}
                        <Column header="Referencia" body={(fila: PagoListado) => fila.numeroReferencia ?? ''} style={{ minWidth: '9rem' }} />
                        <Column header="Recibió" body={(fila: PagoListado) => fila.recibio ?? '—'} style={{ minWidth: '11rem' }} />
                    </DataTable>

                    <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_COMBINADO_EN_LISTA} />
                </div>
            </div>

            {/* Criterio 3 — el arqueo, calculado en el servidor sobre el rango filtrado completo. */}
            <div className="col-12">
                <div className="card">
                    <div className="flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                        <h5 className="m-0">{TITULO_ARQUEO}</h5>
                        <Tag severity="success" value={`Total ${enMoneda(totalArqueado)}`} />
                    </div>

                    <DataTable value={resumen} dataKey="formaPagoId" emptyMessage="Sin cobros en el período." responsiveLayout="scroll">
                        <Column field="formaPago" header="Forma de pago" />
                        <Column header="Pagos" body={(fila: ArqueoPorForma) => fila.cantidad} />
                        <Column header="Total" body={(fila: ArqueoPorForma) => <strong>{enMoneda(fila.monto)}</strong>} />
                    </DataTable>

                    <Message severity="info" className="w-full mt-3 justify-content-start" text={AVISO_ARQUEO_DEL_RANGO} />
                </div>
            </div>
        </div>
    );
};

export default PagosPage;
